import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { stdin, stderr } from 'node:process'
import { spawn } from 'node:child_process'
import { browser, profile, root } from './core.mjs'

const origin = 'https://www.xiaohongshu.com'

// The user types only in a private terminal. No arguments, chat messages or screenshots.
async function prompt(label) {
  if (!stdin.isTTY || !stderr.isTTY) throw new Error('tty')
  const output = new Writable({ write(_chunk, _encoding, done) { done() } })
  const rl = createInterface({ input: stdin, output, terminal: true, historySize: 0 })
  const controller = new AbortController()
  rl.on('SIGINT', () => controller.abort())
  stderr.write(label)
  try {
    return (await rl.question('', { signal: AbortSignal.any([
      controller.signal, AbortSignal.timeout(120000)
    ]) })).trim()
  } finally { rl.close(); stderr.write('\n') }
}

function launchOptions(executablePath) {
  const noSandbox = process.env.REDBOOK_NO_SANDBOX === '1'
  return {
    executablePath,
    headless: true,
    chromiumSandbox: !noSandbox,
    viewport: { width: 1280, height: 900 },
    locale: 'zh-CN',
    args: [
      ...(noSandbox ? ['--no-sandbox', '--disable-dev-shm-usage'] : []),
      '--disable-blink-features=AutomationControlled',
      '--no-first-run',
      '--no-default-browser-check',
    ],
  }
}

async function saveScreenshot(page, label) {
  const dir = process.env.REDBOOK_AUTH_SCREENSHOT_DIR || join(root, 'auth')
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const path = join(dir, `xhs-${label}-${Date.now()}.png`)
  await page.screenshot({ path, fullPage: false })
  return path
}

async function ensureConsentChecked(page) {
  const check = page.locator('input[type="checkbox"]').first()
  if (await check.isVisible().catch(() => false)) {
    if (!await check.isChecked().catch(() => false)) {
      await check.check({ force: true }).catch(async () => {
        await check.click({ force: true })
      })
    }
  }
  const consentText = page.getByText('我已阅读并同意', { exact: false }).first()
  if (await consentText.isVisible().catch(() => false)) {
    const box = await consentText.boundingBox().catch(() => null)
    if (box && !(await check.isChecked().catch(() => true))) {
      await page.mouse.click(Math.max(0, box.x - 18), box.y + box.height / 2)
      await page.waitForTimeout(300)
    }
  }
}

export async function sms(page, ask) {
  const guard = () => {
    if (new URL(page.url()).origin !== origin) throw new Error('unexpected_origin')
  }
  guard()
  const phone = page.getByPlaceholder(/手机号/).first()
  if (!await phone.isVisible()) await page.getByText('登录', { exact: true }).first().click()
  await phone.waitFor({ state: 'visible' })
  const consent = await ask('Review the terms on Xiaohongshu first. Type YES to agree and request one SMS (input hidden): ')
  if (consent !== 'YES') return 'cancelled'
  const number = await ask('Your mainland China mobile number (hidden): ')
  if (!/^1[3-9]\d{9}$/.test(number)) return 'invalid_input'
  guard()
  await phone.fill(number)
  await ensureConsentChecked(page)
  guard()
  await page.getByText('获取验证码', { exact: true }).first().click()
  const code = await ask('SMS code (hidden). If challenged or no SMS arrives, press Enter to stop: ')
  if (!code) return 'verification_required'
  if (!/^\d{4,6}$/.test(code)) return 'invalid_input'
  guard()
  await page.getByPlaceholder(/验证码/).first().fill(code)
  guard()
  await page.getByRole('button', { name: '登录', exact: true }).last().click()
  await phone.waitFor({ state: 'hidden', timeout: 15000 })
  guard()
  return 'submitted'
}

export async function login() {
  if (!stdin.isTTY || !stderr.isTTY) return { status: 'terminal_required' }
  const executablePath = browser()
  if (!executablePath) return { status: 'browser_required' }
  const pw = await import('playwright-core').catch(() => null)
  if (!pw) return { status: 'playwright_required' }
  let context
  try {
    context = await pw.chromium.launchPersistentContext(profile, launchOptions(executablePath))
    const page = context.pages()[0] || await context.newPage()
    page.setDefaultTimeout(12000)
    await page.goto(origin + '/explore', { waitUntil: 'domcontentloaded', timeout: 30000 })
    return { status: await sms(page, prompt) }
  } catch {
    return { status: context ? 'login_incomplete' : 'browser_launch_failed' }
  } finally {
    if (context) await context.close()
  }
}

export async function smsLogin(number, code) {
  if (!/^1[3-9]\d{9}$/.test(number || '')) return { status: 'invalid_input' }
  if (code !== undefined && !/^\d{4,6}$/.test(code)) return { status: 'invalid_input' }
  const executablePath = browser()
  if (!executablePath) return { status: 'browser_required' }
  const pw = await import('playwright-core').catch(() => null)
  if (!pw) return { status: 'playwright_required' }

  let context
  let page
  try {
    context = await pw.chromium.launchPersistentContext(profile, launchOptions(executablePath))
    page = context.pages()[0] || await context.newPage()
    page.setDefaultTimeout(15000)
    await page.goto(origin + '/explore', { waitUntil: 'domcontentloaded', timeout: 60000 })
    const guard = () => {
      if (new URL(page.url()).origin !== origin) throw new Error('unexpected_origin')
    }
    guard()

    const phoneInput = page.getByPlaceholder(/手机号/).first()
    if (!await phoneInput.isVisible().catch(() => false)) {
      await page.getByText('登录', { exact: true }).first().click()
    }
    await phoneInput.waitFor({ state: 'visible' })
    await phoneInput.fill(number)
    await ensureConsentChecked(page)
    guard()

    if (!code) {
      await page.getByText('获取验证码', { exact: true }).first().click()
      await page.waitForTimeout(1500)
      const screenshot = await saveScreenshot(page, 'sms-requested')
      return { status: 'sms_sent', screenshot }
    }

    await page.getByPlaceholder(/验证码/).first().fill(code)
    guard()
    await page.getByRole('button', { name: '登录', exact: true }).last().click()
    await phoneInput.waitFor({ state: 'hidden', timeout: 15000 })
    guard()
    return { status: 'submitted' }
  } catch {
    const screenshot = page ? await saveScreenshot(page, 'login-error').catch(() => undefined) : undefined
    return context
      ? { status: 'login_incomplete', ...(screenshot ? { screenshot } : {}) }
      : { status: 'browser_launch_failed' }
  } finally {
    if (context) await context.close()
  }
}

// Launch the installed browser directly. The site owns the entire interaction.
export async function browserLogin() {
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY)
    return { status: 'desktop_required' }
  const executablePath = browser()
  if (!executablePath) return { status: 'browser_required' }
  return waitForBrowser(spawn(executablePath, [
    '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check',
    '--disable-background-mode', '--new-window', origin + '/explore'
  ], { stdio: 'ignore' }))
}

export function waitForBrowser(child, timeout = 300000) {
  return new Promise(resolve => {
    const finish = status => {
      clearTimeout(timer)
      resolve({ status })
    }
    const timer = setTimeout(() => {
      child.unref()
      finish('login_timeout')
    }, timeout)
    child.once('error', () => finish('browser_launch_failed'))
    child.once('close', code => finish(code === 0 ? 'submitted' : 'browser_launch_failed'))
  })
}
