import { accessSync, constants, existsSync, mkdirSync, readFileSync, renameSync,
  rmdirSync, statSync, writeFileSync } from 'node:fs'
import { delimiter, dirname, isAbsolute, join } from 'node:path'
import { homedir } from 'node:os'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'

export const cli = fileURLToPath(new URL('../node_modules/@lucasygu/redbook/dist/cli.js', import.meta.url))
export const root = process.env.REDBOOK_SAFE_HOME || join(homedir(), '.redbook-safe')
export const profile = process.env.REDBOOK_CHROME_PROFILE || join(root, 'profile')

export const detail = new Set(['read', 'comments', 'board', 'analyze-viral', 'viral-template', 'account-report'])
export const writeCommands = new Set(['post', 'comment', 'reply', 'batch-reply', 'collect', 'uncollect', 'like', 'delete'])
const single = new Set(['search', 'topics', 'user', 'user-posts', 'followers', 'following', ...detail])
const zero = new Set(['doctor', 'login', 'login-browser', 'whoami', 'favorites', 'feed', 'health', 'boards'])
const multiArg = new Set(['viral-template', 'account-report', 'render'])
const blockedFlags = new Set(['--chrome-profile', '--cookie-source', '--cookie-string', '--platform', '--global', '--help', '-h'])

export function valid([cmd, ...args], env = process.env) {
  if (!cmd || /[\x00-\x1f]/.test(cmd)) return false
  if (args.some(a => typeof a !== 'string' || !a.trim() || /[\x00-\x1f]/.test(a))) return false
  if (cmd === 'login-sms') return args.length >= 1 && args.length <= 2 && !args[0].startsWith('-') && !(args[1]?.startsWith('-'))
  if (zero.has(cmd)) return args.length === 0
  if (writeCommands.has(cmd)) {
    if (env.REDBOOK_SAFE_ALLOW_WRITE !== '1') return false
    return args.length >= 1 && !args.some(a => blockedFlags.has(a.split('=')[0]))
  }
  if (multiArg.has(cmd)) {
    return args.length >= 1 && !args[0].startsWith('-') && !args.some(a => blockedFlags.has(a.split('=')[0]))
  }
  return single.has(cmd) && args.length === 1 && !args[0].trim().startsWith('-')
}

export function cooldownMs(cmd, env = process.env) {
  if (env.REDBOOK_SAFE_DISABLE === '1') return 0
  const base = writeCommands.has(cmd) ? 180_000 : detail.has(cmd) ? 20_000 : 10_000
  const rawPct = env.REDBOOK_SAFE_JITTER_PCT
  const pct = rawPct === undefined ? 0.5 : Math.max(0, Math.min(1, Number(rawPct) / 100))
  if (!Number.isFinite(pct) || pct === 0) return base
  const min = Math.max(0, base * (1 - pct))
  const max = base * (1 + pct)
  return Math.round(min + Math.random() * (max - min))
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

export function exportCookies(cookieFile = process.env.REDBOOK_COOKIE_FILE) {
  if (!cookieFile || !existsSync(join(profile, 'Default'))) return false
  mkdirSync(dirname(cookieFile), { recursive: true, mode: 0o700 })
  const env = { ...process.env, HOME: root, USERPROFILE: root }
  const res = spawnSync(process.execPath, [
    cli, 'auth', 'export', '--output', cookieFile,
    '--cookie-source', 'chrome', '--chrome-profile', join(profile, 'Default'),
    '--platform', 'xhs', '--json'
  ], { env, encoding: 'utf8', timeout: 30000, stdio: ['ignore', 'pipe', 'pipe'] })
  return res.status === 0
}
