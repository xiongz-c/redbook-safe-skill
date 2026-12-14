import { accessSync, constants, existsSync, mkdirSync, readFileSync, renameSync,
  rmdirSync, statSync, writeFileSync } from 'node:fs'
import { delimiter, isAbsolute, join } from 'node:path'
import { homedir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

export const cli = fileURLToPath(new URL('../node_modules/@lucasygu/redbook/dist/cli.js', import.meta.url))
export const root = process.env.REDBOOK_SAFE_HOME || join(homedir(), '.redbook-safe')
export const profile = join(root, 'profile')
export const detail = new Set(['read', 'comments'])
const single = new Set(['search', 'topics', 'user', 'user-posts', ...detail])
const zero = new Set(['doctor', 'login', 'login-browser', 'whoami', 'favorites'])

export function valid([cmd, ...args]) {
  if (zero.has(cmd)) return args.length === 0
  return single.has(cmd) && args.length === 1 && !!args[0].trim() &&
    !args[0].trim().startsWith('-') && !/[\x00-\x1f]/.test(args[0])
}

export function browser(env = process.env) {
  const names = ['chromium', 'chromium-browser', 'google-chrome', 'google-chrome-stable', 'chrome.exe']
  const paths = (env.PATH || '').split(delimiter).filter(isAbsolute)
  const candidates = env.CHROMIUM_PATH ? [env.CHROMIUM_PATH] : [
    ...paths.flatMap(dir => names.map(n => join(dir, n))),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    ...[env.PROGRAMFILES, env.LOCALAPPDATA].filter(Boolean).map(dir =>
      join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe'))
  ]
  return candidates.find(p => {
    try {
      if (!isAbsolute(p) || !statSync(p).isFile()) return false
      accessSync(p, constants.X_OK)
      return true
    } catch { return false }
  })
}

export async function serial(dir, delay, run) {
  mkdirSync(dir, { recursive: true, mode: 0o700 })
  const lock = join(dir, 'busy')
  const stamp = join(dir, 'last')
  try { mkdirSync(lock) } catch (err) {
    if (err.code === 'EEXIST') return { status: 'busy' }
    throw err
  }
  try {
    if (existsSync(stamp)) {
      const last = Number(readFileSync(stamp, 'utf8'))
      if (!Number.isSafeInteger(last) || last > Date.now()) return { status: 'check_clock' }
      const wait = last + delay - Date.now()
      if (wait > 0) await sleep(wait)
    }
    return await run()
  } finally {
    try {
      writeFileSync(stamp + '.tmp', String(Date.now()), { mode: 0o600 })
      renameSync(stamp + '.tmp', stamp)
    } finally { rmdirSync(lock) }
  }
}

export function decode(cmd, result) {
  if (result.error) return { status: 'execution_failed' }
  if (result.status !== 0) {
    const message = result.stderr || ''
    if (/NeedVerify|captcha|verification|验证码|验证失败|风控|risk.control/i.test(message))
      return { status: 'verification_required' }
    if (/-104\b/.test(message)) return { status: 'permission_denied' }
    if (/expired|guest|not logged|no .*cookie|登录过期/i.test(message))
      return { status: 'login_required' }
    return { status: 'upstream_error' }
  }
  let data
  try { data = JSON.parse(result.stdout) } catch { return { status: 'invalid_response' } }
  if (cmd === 'whoami') {
    const active = data && !data.guest && !data.is_guest && (data.user_id || data.red_id)
    return { status: active ? 'ok' : 'login_required' }
  }
  return { status: 'ok', data }
}

export function query(cmd, args, useProfile = existsSync(join(root, 'active'))) {
  const env = { ...process.env }
  const flags = ['--json', '--platform', 'xhs']
  if (useProfile) {
    if (!existsSync(join(profile, 'Default'))) return { status: 'login_required' }
    // Isolate the dedicated profile from any pre-existing upstream account.
    env.HOME = env.USERPROFILE = root
    delete env.REDBOOK_COOKIE_FILE
    delete env.REDBOOK_COOKIE_STRING
    flags.push('--chrome-profile', join(profile, 'Default'))
  } else if (!existsSync(env.REDBOOK_COOKIE_FILE || join(homedir(), '.redbook', 'cookies.json'))) {
    return { status: 'login_required' }
  } else {
    delete env.REDBOOK_COOKIE_STRING
  }
  return decode(cmd, spawnSync(process.execPath, [cli, cmd, ...args, ...flags], {
    env, encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe']
  }))
}
