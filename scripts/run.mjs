#!/usr/bin/env node
import { existsSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { browser, cli, detail, query, root, serial, valid } from './core.mjs'
import { login, browserLogin } from './login.mjs'

async function main(argv) {
  if (!valid(argv)) return { status: 'invalid_command' }
  if (!isAbsolute(root)) return { status: 'invalid_home' }
  if (!existsSync(cli)) return { status: 'install_required' }
  const [cmd, ...args] = argv
  const run = (name, fn) => serial(root, detail.has(name) ? 20000 : 10000, fn)
  if (cmd === 'login' || cmd === 'login-browser') {
    const answer = await run(cmd, cmd === 'login' ? login : browserLogin)
    if (answer.status !== 'submitted') return answer
    return run('whoami', () => {
      const check = query('whoami', [], true)
      if (check.status === 'ok') writeFileSync(join(root, 'active'), 'profile', { mode: 0o600 })
      return check
    })
  }
  if (cmd === 'doctor') {
    const check = await run('whoami', () => query('whoami', []))
    if (check.status === 'login_required') {
      check.browserFound = Boolean(browser())
      try { import.meta.resolve('playwright-core'); check.playwright = true }
      catch { check.playwright = false }
    }
    return check
  }
  return run(cmd, () => query(cmd, args))
}

const result = await main(process.argv.slice(2)).catch(() => ({ status: 'local_error' }))
console.log(JSON.stringify(result))
process.exitCode = result.status === 'ok' ? 0 : 1
