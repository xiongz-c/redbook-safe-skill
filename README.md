# redbook-safe-skill

A read-only [Agent Skill](https://agentskills.io/) for Xiaohongshu (小红书) research, powered by [@lucasygu/redbook](https://github.com/lucasygu/redbook). Search notes, read comments and inspect profiles from the terminal. A saved upstream login lets queries run without launching a browser.

**Experimental · Node.js 22+ · MIT**

[简体中文](README.zh-CN.md) · [Skill instructions](SKILL.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

This independent project adds a command allowlist, local scheduling, a JSON status interface and an optional interactive SMS login helper. It has no chat platform dependency. Xiaohongshu and the upstream authors do not sponsor or endorse this project.

## Quick start

Use a private OS account. For Codex, clone the repository into your personal skills directory and restart the agent after installation. For CLI use, clone anywhere.

```sh
git clone https://github.com/xiongz-c/redbook-safe-skill.git ~/.agents/skills/redbook-safe-skill
cd ~/.agents/skills/redbook-safe-skill
npm ci --ignore-scripts
node scripts/run.mjs doctor
```

With an existing upstream saved login, you can install only the query dependencies using `npm ci --ignore-scripts --omit=optional`. The first check makes an authenticated upstream request if a login is available. It prints a status without account details. Exit code 0 means success. An unconfigured installation should return `login_required` with exit code 1.

## Authentication

- **Agent-assisted desktop login** — The agent can start `node scripts/run.mjs login-browser` without a terminal or Playwright. Sign in directly on Xiaohongshu using the available login methods, then close the dedicated browser window within five minutes. The command verifies the account before the agent resumes. The browser opens on the machine running the command. On a headless Linux host this returns `desktop_required`.
- **Existing setup** — The CLI uses the upstream saved login under the current user's home directory or the file selected by `REDBOOK_COOKIE_FILE`. Keep this file private. See the [upstream documentation](https://github.com/lucasygu/redbook#readme) for supported setup methods.
- **Optional SMS helper** — Run `npm run login` yourself in a private interactive terminal. Install Chrome or Chromium separately. Use a non-root account with a working browser sandbox. No desktop or chat bot is required. Review Xiaohongshu's terms first. The helper requests consent, a mainland China phone number and the SMS code using hidden prompts. It opens the official site in headless Chromium and checks the result through upstream `whoami`. A successful check selects the dedicated local browser profile for future runs. The upstream CLI may require browser access in profile mode.
- **Challenges** — Stop on verification prompts, layout changes or missing messages. Complete any required checks directly with the service. There is no automatic retry. Site layout, OS key storage and account restrictions can affect login. Live SMS delivery and account access are unverified.

The wrapper stores a timestamp, a transient lock directory and, if you use the helper, a private browser profile and selection marker. Protect the whole state directory. Keep it outside the checkout and cloud sync. Never post login data, raw query results or terminal transcripts in issues. Use a separate OS account for each user. Only run with accounts and content you are authorized to access.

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
```

Replace placeholders with your own URLs. Query results use `{"status":"ok","data":...}`. Both `whoami` and `doctor` omit the identity payload. Results can include personal data. The wrapper rejects extra flags and write operations. This policy applies only to commands invoked through this wrapper.

| Setting | Default |
| --- | --- |
| `REDBOOK_SAFE_HOME` | Absolute state directory, default `~/.redbook-safe` |
| `CHROMIUM_PATH` | Optional absolute browser executable override. Otherwise search PATH and common application locations |
| `REDBOOK_COOKIE_FILE` | Optional absolute path for an existing upstream login. A verified dedicated profile takes precedence |

There is a 10-second interval after the previous invocation, or 20 seconds before reading a note or comments. Concurrent calls return `busy`. Scheduling applies to CLI invocations. Upstream may perform multiple requests internally. No scheduling policy guarantees platform access. If a process was killed, verify no command is running before removing an empty stale `busy` directory from the state directory.

| Status | Next step |
| --- | --- |
| `login_required` | Complete one of the login options above |
| `terminal_required` | Use your own interactive terminal |
| `browser_required`, `playwright_required`, `browser_launch_failed` | Check the full install, browser path, user and sandbox |
| `verification_required`, `permission_denied`, `login_incomplete` | Stop and check your account directly |
| `upstream_error`, `invalid_response` | Stop and check upstream compatibility |

## Development

```sh
npm ci --ignore-scripts
npm test
node checks/browser.mjs
```

The unit tests use synthetic data and the installed upstream CLI's help output. The optional browser check needs a sandboxed Chromium and uses an offline HTML fixture. Neither test sends an SMS or verifies live results. Contributions should include offline regression tests and avoid personal data. Respect the platform's terms and other users' privacy.

## License and attribution

[MIT](LICENSE) © 2026 redbook-safe-skill contributors. [@lucasygu/redbook 0.8.2](https://www.npmjs.com/package/@lucasygu/redbook/v/0.8.2) by Lucas Gu provides the Xiaohongshu client and query commands under MIT. [Playwright Core 1.66.0](https://github.com/microsoft/playwright) provides optional browser automation under Apache-2.0. npm installs dependencies separately. Their respective licenses apply. See [third-party notices](THIRD_PARTY_NOTICES.md) and the [lockfile](package-lock.json).
