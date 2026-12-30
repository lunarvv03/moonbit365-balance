# MoonBit 365 额度显示（Userscript）

在 **moonbit365.com 网页版** 的右下角加一个“额度/余额”面板：显示可用余额（¥）与 5 小时 / 本周 / 本月 / 总额四个用量窗口，每 60 秒自动刷新，可手动刷新/关闭。

- 脚本文件：`moonbit365-balance.user.js`
- 适用：Tampermonkey（Chrome / Edge / Firefox 均可）
- 许可证：MIT
- 作者：lunarvv03

## 它怎么工作

1. 钩住页面自己的 `fetch` / `XHR`，只读地记录页面发出的 `Authorization: Bearer ...` 令牌（保存在浏览器内存，不发往任何地方）；
2. 调用 MoonBit 365 官方余额接口 `GET /v1/deepseek/status`（与官方桌面端 `desktop/backend/engine/api_balance.mbt` 使用的接口相同）；
3. 解析返回的 JSON：`available_credits_cny`、`next_expires_at`、`five_hour_* / weekly_* / monthly_* / total_*` 等字段并渲染。

## 安装

1. 浏览器装 [Tampermonkey](https://www.tampermonkey.net/) 扩展；
2. Tampermonkey → 添加新脚本 → 粘贴 `moonbit365-balance.user.js` 全部内容 → 保存；
3. 打开 https://moonbit365.com/cloud 并登录 → 右下角出现「MoonBit 365 额度」面板。

> Chrome 138+ 需要在 `chrome://extensions` → Tampermonkey → 详情 → 打开「允许用户脚本 / Allow User Scripts」，否则脚本不会执行。

## 说明与免责

- 这是非官方工具，只读显示你自己账户的额度，不修改任何数据、不上传任何信息；
- 依赖 MoonBit 365 的账户接口与会话，官方改版后可能失效；
- 若页面显示「未取到登录凭据（401）」：刷新页面后点“刷新”；脚本会复用页面自己的令牌。

## English

Adds a small floating panel to the **MoonBit 365 web console** showing your remaining credit (`available_credits_cny`) and usage windows (5-hour / weekly / monthly / total) by calling the official `GET /v1/deepseek/status` endpoint with the page's own session. Read-only; no data leaves the browser.
