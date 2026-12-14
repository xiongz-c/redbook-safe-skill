# redbook-safe-skill

基于 [@lucasygu/redbook](https://github.com/lucasygu/redbook) 的小红书只读 Agent Skill。可用于搜索笔记、阅读评论、查看作者和自己的收藏。已有上游保存的登录状态时，查询无需启动浏览器。无需绑定聊天平台。

[English](README.md) · [技能指令](SKILL.md) · [第三方依赖](THIRD_PARTY_NOTICES.md)

## 安装

需要 Node.js 22 或更高版本。下面以 Codex 的个人技能目录为例，单独使用命令行时可以自行选择目录。

```sh
git clone https://github.com/xiongz-c/redbook-safe-skill.git ~/.agents/skills/redbook-safe-skill
cd ~/.agents/skills/redbook-safe-skill
npm ci --ignore-scripts
node scripts/run.mjs doctor
```

重启 Agent 加载技能。自检返回 `ok` 后即可查询。若只使用上游已保存的登录状态，安装时可加 `--omit=optional` 省去浏览器自动化依赖。

## 登录与使用

**在同一台有桌面的电脑上使用 Agent** 时，登录过期后，Agent 可以直接启动 `node scripts/run.mjs login-browser`。您在小红书官网完成登录，五分钟内关闭该专用浏览器窗口。工具会自动核验登录结果，成功后 Agent 继续原任务。此方式无需用户敲命令，也不依赖 Playwright。远程服务器上的窗口不会出现在聊天客户端。

如果自检返回 `login_required`，可以按[上游说明](https://github.com/lucasygu/redbook#readme)配置本机登录，也可以在本人的私密交互终端运行 `npm run login`。短信助手需要完整安装、Chrome 或 Chromium，以及支持浏览器沙箱的普通用户环境，无需图形桌面。先阅读平台协议，再自行决定是否同意并请求短信。手机号和验证码在本机隐藏输入，切勿发到聊天窗口。

短信登录仍处于实验阶段。离线测试无法验证真实短信送达、线上页面或账号权限。遇到额外验证、登录未完成、权限不足时请停止操作，直接到平台核查。使用独立浏览器配置时，上游可能仍需要访问浏览器。

```sh
node scripts/run.mjs search "城市徒步"
node scripts/run.mjs read "<笔记链接>"
node scripts/run.mjs comments "<笔记链接>"
```

工具会拒绝并发调用。普通命令间隔 10 秒，读取笔记和评论前间隔 20 秒。间隔只约束命令启动，上游单次调用可能产生多个请求。使用前请遵守平台条款并尊重作者隐私。

默认自动查找浏览器，可用 `CHROMIUM_PATH` 指定可执行文件。状态目录默认是 `~/.redbook-safe`，可用 `REDBOOK_SAFE_HOME` 指定绝对路径。上游登录文件可用 `REDBOOK_COOKIE_FILE` 指定。成功验证的独立浏览器配置优先。请将状态和登录文件保存在仓库之外的私有目录，避免同步、上传或随问题报告分享。

## 许可与致谢

本项目采用 [MIT 许可证](LICENSE)。搜索、笔记、评论等核心能力由 Lucas Gu 的 @lucasygu/redbook 提供，采用 MIT 许可证。可选登录功能依赖 Apache-2.0 许可的 Playwright Core。依赖各自保留原许可。项目独立维护，与小红书及上游作者无官方关联。
