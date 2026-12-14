# redbook-safe-skill

基于 [@lucasygu/redbook](https://github.com/lucasygu/redbook) 的小红书安全 Agent Skill。支持搜索笔记、阅读评论、查看作者与收藏、主页信息流、限流检测、爆款分析，以及可选的限频写操作。不依赖特定聊天平台。

[English](README.md) · [技能指令](SKILL.md) · [第三方依赖](THIRD_PARTY_NOTICES.md)

## 安装

需要 Node.js 22 或更高版本：

```sh
git clone https://github.com/xiongz-c/redbook-safe-skill.git ~/.agents/skills/redbook-safe-skill
cd ~/.agents/skills/redbook-safe-skill
npm ci --ignore-scripts
node scripts/run.mjs doctor
```

自检返回 `{"status":"ok"}` 后即可使用。若只使用上游已保存的登录状态，安装时可加 `--omit=optional` 省去 Playwright 依赖。

## 登录方式

1. **已有登录文件**：使用 `~/.redbook/cookies.json` 或 `REDBOOK_COOKIE_FILE` 指定的路径。
2. **本地桌面浏览器登录**：在同一台有桌面的电脑上，Agent 可直接运行 `node scripts/run.mjs login-browser`，用户在打开的官网窗口登录后关闭窗口即可。无桌面环境返回 `desktop_required`。
3. **本机交互终端登录**：在私密终端运行 `npm run login`，隐藏输入手机号与验证码。
4. **无头容器 / 远程两步短信登录**（适合无 TTY、无桌面的服务器或 Docker 容器）：
   - 第一步：`node scripts/run.mjs login-sms "<手机号>"` —— 触发发送短信并返回 `{"status":"sms_sent","screenshot":"..."}`。
   - 第二步：`node scripts/run.mjs login-sms "<手机号>" "<验证码>"` —— 提交验证码、校验 `whoami`、激活配置，并在设置了 `REDBOOK_COOKIE_FILE` 时同步导出 cookie。

遇到额外验证、登录未完成、权限不足时请停止操作。切勿泄露 cookie、token 或隐私信息。

## 常用命令与环境变量

- **只读与分析命令**：`doctor`、`whoami`、`search`、`read`、`comments`、`user`、`user-posts`、`topics`、`favorites`、`feed`、`health`、`boards`、`board`、`followers`、`following`、`analyze-viral`、`viral-template`、`account-report`、`render`
- **写操作命令**（默认禁用，需设置 `REDBOOK_SAFE_ALLOW_WRITE=1`）：`post`、`comment`、`reply`、`batch-reply`、`collect`、`uncollect`、`like`、`delete`
- **并发与限频**：串行加锁（并发返回 `busy`）。基础间隔：列表/搜索 10 秒、详情/分析 20 秒、写操作 180 秒，默认带 `±50%` 随机抖动（`REDBOOK_SAFE_JITTER_PCT` 可调，`REDBOOK_SAFE_DISABLE=1` 仅用于紧急调试）。
- **常用环境变量**：`REDBOOK_SAFE_HOME`、`REDBOOK_CHROME_PROFILE`、`REDBOOK_COOKIE_FILE`、`CHROMIUM_PATH`、`REDBOOK_NO_SANDBOX`、`REDBOOK_AUTH_SCREENSHOT_DIR`、`REDBOOK_SAFE_ALLOW_WRITE`、`REDBOOK_SAFE_JITTER_PCT`、`REDBOOK_SAFE_DISABLE`。

## 许可与致谢

本项目采用 [MIT 许可证](LICENSE)。核心能力由 Lucas Gu 的 @lucasygu/redbook（MIT）提供，可选浏览器自动化依赖 Playwright Core（Apache-2.0）。
