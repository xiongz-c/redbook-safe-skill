// Opt-in test. Never navigates to a live service or sends a message.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { sms } from '../scripts/login.mjs'
import { browser } from '../scripts/core.mjs'

const executablePath = browser()
assert.ok(executablePath)
const app = await chromium.launch({ executablePath, headless:true, chromiumSandbox:true })
try {
  const page = await app.newPage()
  await page.context().setOffline(true)
  await page.setContent(`
    <form onsubmit="return false">
      <input placeholder="手机号">
      <input type="checkbox">
      <button onclick="this.dataset.sent='yes'">获取验证码</button>
      <input placeholder="验证码">
      <button onclick="this.form.hidden=true">登录</button>
    </form>`)
  // Keep the fixture on about:blank and supply only the expected origin to the guard.
  const fixture = {
    url: () => 'https://www.xiaohongshu.com/explore',
    getByPlaceholder: page.getByPlaceholder.bind(page),
    getByRole: page.getByRole.bind(page),
    getByText: page.getByText.bind(page),
    locator: page.locator.bind(page)
  }
  assert.equal(await sms(fixture, async () => 'NO'), 'cancelled')
  assert.equal(await page.locator('[data-sent]').count(), 0)
  const inputs = ['YES', '13' + '0'.repeat(9), '0'.repeat(6)]
  assert.equal(await sms(fixture, async () => inputs.shift()), 'submitted')
  assert.equal(await page.locator('[data-sent]').count(), 1)
  console.log('Offline browser fixture passed')
} finally { await app.close() }
