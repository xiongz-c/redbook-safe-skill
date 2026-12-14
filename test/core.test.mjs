import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, readdirSync, rmSync, existsSync, mkdirSync, writeFileSync, cpSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { browser, cli, cooldownMs, decode, serial, valid } from '../scripts/core.mjs'
import { sms, waitForBrowser } from '../scripts/login.mjs'

function temp(t) {
  const dir = mkdtempSync(join(tmpdir(), 'redbook-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return dir
}

test('only reviewed commands and positional inputs pass', () => {
  for (const args of [[], ['post'], ['like','a'], ['auth','export'], ['search','--help'],
    ['read','url','--json'], ['login','unexpected'], ['user',''], ['favorites','extra']]) {
    assert.equal(valid(args), false)
  }
  assert.ok(valid(['search','城市 徒步']))
  assert.ok(valid(['doctor']))
})

test('upstream supports every required option', () => {
  assert.ok(existsSync(cli))
  for (const cmd of ['whoami','search','read','comments','user','user-posts','favorites','topics']) {
    const res = spawnSync(process.execPath, [cli, cmd, '--help'], { encoding: 'utf8' })
    assert.equal(res.status, 0)
    for (const flag of ['--json','--chrome-profile','--platform']) assert.ok(res.stdout.includes(flag))
  }
})

test('concurrency, cooldown and cleanup after failure', async t => {
  const dir = temp(t)
  await serial(dir, 0, async () => {
    const other = await serial(dir, 0, () => assert.fail())
    assert.equal(other.status, 'busy')
  })
  const first = Number(readFileSync(join(dir,'last')))
  await assert.rejects(serial(dir, 40, () => { throw Error('sample') }))
  assert.ok(Date.now() - first >= 38)
  assert.deepEqual(readdirSync(dir), ['last'])
  assert.match(readFileSync(join(dir,'last'),'utf8'), /^\d+$/)
})

test('guest and verification cases fail closed without echoing diagnostics', () => {
  for (const stdout of ['{}','{"guest":true,"user_id":"example"}','null']) {
    assert.deepEqual(decode('whoami',{ status: 0, stdout }), { status: 'login_required' })
  }
  assert.deepEqual(decode('whoami',{ status: 0, stdout: '{"user_id":"example"}' }), { status:'ok' })
  for (const [message, status] of [['NeedVerify','verification_required'],['-104','permission_denied'],
    ['Session expired','login_required'],['unknown','upstream_error']]) {
    assert.deepEqual(decode('search',{ status:1, stderr:message + ' private' }), { status })
  }
})

test('configurable browser discovery ignores relative paths', () => {
  assert.equal(browser({ PATH:'.' }), undefined)
  assert.equal(browser({ CHROMIUM_PATH:process.execPath }), process.execPath)
  assert.equal(browser({ CHROMIUM_PATH:'relative' }), undefined)
})

test('no-browser CLI contract with a synthetic upstream and isolated HOME', t => {
  const dir = temp(t)
  cpSync('scripts', join(dir,'scripts'), { recursive:true })
  const dist = join(dir,'node_modules/@lucasygu/redbook/dist')
  mkdirSync(dist, {recursive:true})
  writeFileSync(join(dist,'cli.js'), `
    if (!process.argv.includes('--json')) process.exit(1)
    console.log(JSON.stringify(process.argv[2] === 'whoami' ? {user_id:'example'} : {items:[]}))
  `)
  const run = (...args) => {
    const res = spawnSync(process.execPath, [join(dir,'scripts/run.mjs'), ...args], {
      encoding:'utf8', env:{ HOME:dir, USERPROFILE:dir, PATH:'', REDBOOK_SAFE_HOME:temp(t) }
    })
    assert.equal(res.stderr,'')
    return JSON.parse(res.stdout)
  }
  assert.deepEqual(run('doctor'), {status:'login_required', browserFound:false, playwright:false})
  assert.equal(run('login').status, 'terminal_required')
  mkdirSync(join(dir,'.redbook'))
  writeFileSync(join(dir,'.redbook/cookies.json'), '{}')
  assert.deepEqual(run('doctor'), {status:'ok'})
  assert.deepEqual(run('search','example'), {status:'ok',data:{items:[]}})
})

test('login rejects other origins before prompting', async () => {
  await assert.rejects(sms({ url:()=>'https://example.org/' }, () => assert.fail()), /unexpected_origin/)
})

test('expanded read commands and opt-in write commands validation', () => {
  for (const cmd of ['health', 'feed', 'boards']) {
    assert.ok(valid([cmd]))
    assert.equal(valid([cmd, 'extra']), false)
  }
  for (const cmd of ['board', 'followers', 'following', 'analyze-viral']) {
    assert.ok(valid([cmd, 'target']))
    assert.equal(valid([cmd]), false)
  }
  assert.ok(valid(['viral-template', 'url1', 'url2']))
  assert.ok(valid(['account-report', 'user1', 'user2']))
  assert.equal(valid(['post', '--title', 'hi'], {}), false)
  assert.ok(valid(['post', '--title', 'hi'], { REDBOOK_SAFE_ALLOW_WRITE: '1' }))
  assert.equal(valid(['post', '--chrome-profile', '/tmp'], { REDBOOK_SAFE_ALLOW_WRITE: '1' }), false)
})

test('login-sms validation and invalid input handling', async () => {
  assert.ok(valid(['login-sms', '13800138000']))
  assert.ok(valid(['login-sms', '13800138000', '123456']))
  assert.equal(valid(['login-sms']), false)
  assert.equal(valid(['login-sms', '--help']), false)
  assert.equal(valid(['login-sms', '13800138000', '123456', 'extra']), false)
  const { smsLogin } = await import('../scripts/login.mjs')
  assert.deepEqual(await smsLogin('bad-phone'), { status: 'invalid_input' })
  assert.deepEqual(await smsLogin('13800138000', 'abc'), { status: 'invalid_input' })
})

test('cooldownMs respects disable flag, jitter pct, and write tier', () => {
  assert.equal(cooldownMs('search', { REDBOOK_SAFE_DISABLE: '1' }), 0)
  assert.equal(cooldownMs('search', { REDBOOK_SAFE_JITTER_PCT: '0' }), 10_000)
  assert.equal(cooldownMs('read', { REDBOOK_SAFE_JITTER_PCT: '0' }), 20_000)
  assert.equal(cooldownMs('post', { REDBOOK_SAFE_JITTER_PCT: '0' }), 180_000)
  const sample = cooldownMs('search', { REDBOOK_SAFE_JITTER_PCT: '50' })
  assert.ok(sample >= 5_000 && sample <= 15_000)
})

test('desktop login accepts no arguments and handles missing display without a prompt', t => {
  assert.ok(valid(['login-browser']))
  assert.equal(valid(['login-browser', 'extra']), false)
  if (process.platform !== 'linux') return
  const res = spawnSync(process.execPath, ['scripts/run.mjs', 'login-browser'], {
    encoding: 'utf8', env: { HOME: temp(t), REDBOOK_SAFE_HOME: temp(t), PATH: '' }
  })
  assert.equal(res.status, 1)
  assert.deepEqual(JSON.parse(res.stdout), { status: 'desktop_required' })
})

test('desktop exit only signals submission, with distinct error and timeout paths', async () => {
  const { EventEmitter } = await import('node:events')
  for (const [code, status] of [[0, 'submitted'], [1, 'browser_launch_failed'], [null, 'browser_launch_failed']]) {
    const child = new EventEmitter()
    const pending = waitForBrowser(child)
    child.emit('close', code)
    assert.deepEqual(await pending, { status })
  }
  const child = new EventEmitter()
  child.unref = () => {}
  assert.deepEqual(await waitForBrowser(child, 5), { status: 'login_timeout' })
})

test('write commands fail closed with write_disabled unless enabled', t => {
  const dir = temp(t)
  cpSync('scripts', join(dir, 'scripts'), { recursive: true })
  const dist = join(dir, 'node_modules/@lucasygu/redbook/dist')
  mkdirSync(dist, { recursive: true })
  writeFileSync(join(dist, 'cli.js'), 'console.log("{}")')
  const res = spawnSync(process.execPath, [join(dir, 'scripts/run.mjs'), 'like', 'https://www.xiaohongshu.com/explore/123'], {
    encoding: 'utf8', env: { HOME: dir, USERPROFILE: dir, PATH: '', REDBOOK_SAFE_HOME: temp(t) }
  })
  assert.equal(res.status, 1)
  assert.deepEqual(JSON.parse(res.stdout), { status: 'write_disabled' })
})
