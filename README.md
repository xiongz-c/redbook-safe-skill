# redbook-safe-skill

A serialized [Agent Skill](https://agentskills.io/) for Xiaohongshu (小红书) research and optional rate-limited actions, powered by [@lucasygu/redbook](https://github.com/lucasygu/redbook). Search notes, read comments, inspect profiles/boards/health/viral analytics, and optionally perform write actions with built-in cooldowns and jitter.

**Experimental · Node.js 22+ · MIT**

[简体中文](README.zh-CN.md) · [Skill instructions](SKILL.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

This independent project adds a command allowlist, serialized locking, randomized cooldown jitter, a JSON status interface, and optional browser/SMS login helpers. It has no chat platform dependency. Xiaohongshu and the upstream authors do not sponsor or endorse this project.

## Quick start

```sh
git clone https://github.com/xiongz-c/redbook-safe-skill.git ~/.agents/skills/redbook-safe-skill
cd ~/.agents/skills/redbook-safe-skill
npm ci --ignore-scripts
node scripts/run.mjs doctor
```

With an existing upstream saved login, you can install only the query dependencies using `npm ci --ignore-scripts --omit=optional`. Exit code `0` with `{"status":"ok"}` means ready.

## Authentication

- **Existing setup** — Uses the upstream saved login under `~/.redbook/cookies.json` or the file selected by `REDBOOK_COOKIE_FILE`. Keep this file private.
- **Agent-assisted desktop login** — On a local machine with a desktop, the agent can start `node scripts/run.mjs login-browser` without Playwright. Sign in on Xiaohongshu and close the window within five minutes. On headless Linux this returns `desktop_required`.
- **Interactive terminal SMS helper** — Run `npm run login` in a private interactive terminal. Prompts for consent, phone number, and SMS code are hidden.
- **Headless / container two-step SMS login** — For headless servers or containers without a TTY or desktop:
  1. `node scripts/run.mjs login-sms "<phone>"` — requests an SMS code and returns `{"status":"sms_sent","screenshot":"..."}`.
  2. `node scripts/run.mjs login-sms "<phone>" "<code>"` — submits the code, verifies with `whoami`, selects the profile, and exports cookies to `REDBOOK_COOKIE_FILE` if configured.
- **Challenges** — Stop on verification prompts, layout changes, or missing messages. Never share cookies, tokens, or raw session data.

## Usage

Run one command at a time from the repository root.

```sh
node scripts/run.mjs doctor
node scripts/run.mjs search "城市徒步"
node scripts/run.mjs read "<note-url>"
node scripts/run.mjs comments "<note-url>"
node scripts/run.mjs user "<profile-url>"
node scripts/run.mjs user-posts "<profile-url>"
node scripts/run.mjs topics "摄影"
node scripts/run.mjs favorites
node scripts/run.mjs feed
node scripts/run.mjs health
node scripts/run.mjs boards
node scripts/run.mjs board "<board-url>"
node scripts/run.mjs followers "<user-id>"
node scripts/run.mjs following "<user-id>"
node scripts/run.mjs analyze-viral "<note-url>"
node scripts/run.mjs viral-template "<url1>" "<url2>"
node scripts/run.mjs account-report "<user1>"
```

Write commands (`post`, `comment`, `reply`, `batch-reply`, `collect`, `uncollect`, `like`, `delete`) are **disabled by default** (`write_disabled`). Set `REDBOOK_SAFE_ALLOW_WRITE=1` to enable them.

## Environment Variables

| Setting | Default / Description |
| --- | --- |
| `REDBOOK_SAFE_HOME` | Absolute state directory, default `~/.redbook-safe` |
| `REDBOOK_CHROME_PROFILE` | Optional browser profile directory, default `$REDBOOK_SAFE_HOME/profile` |
| `REDBOOK_COOKIE_FILE` | Optional path for upstream cookies (used directly or synced on `login-sms`) |
| `CHROMIUM_PATH` | Optional absolute browser executable override |
| `REDBOOK_NO_SANDBOX` | Set to `1` in Docker/containers where Chromium sandbox is unavailable |
| `REDBOOK_AUTH_SCREENSHOT_DIR` | Optional directory for `login-sms` screenshots, default `$REDBOOK_SAFE_HOME/auth` |
| `REDBOOK_SAFE_ALLOW_WRITE` | Set to `1` to allow write commands (`post`, `like`, `comment`, etc.) |
| `REDBOOK_SAFE_JITTER_PCT` | Cooldown jitter percentage (`0`–`100`), default `50` |
| `REDBOOK_SAFE_DISABLE` | Set to `1` only for emergency debugging to skip cooldown delays |

Base cooldowns (before jitter): `10s` for list/search commands, `20s` for detail/analysis commands, and `180s` for write commands. Concurrent calls return `busy`.

## Development

```sh
npm ci --ignore-scripts
npm test
node checks/browser.mjs
```

## License and attribution

[MIT](LICENSE) © 2026 redbook-safe-skill contributors. [@lucasygu/redbook 0.8.2](https://www.npmjs.com/package/@lucasygu/redbook/v/0.8.2) by Lucas Gu (MIT). [Playwright Core 1.66.0](https://github.com/microsoft/playwright) (Apache-2.0). See [third-party notices](THIRD_PARTY_NOTICES.md).
