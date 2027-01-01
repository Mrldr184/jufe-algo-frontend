# packages/userscript

洛谷 / QOJ / AtCoder 浏览器油猴脚本（JUFE Algo 提交同步）的源码、构建与模拟验证。当前脚本版本 **0.4.5**，由 `package.json` 的 `version` 单一配置源驱动；公开安装产物 `public/userscript/jufe-algo-sync.user.js` 与 `jufe-algo-sync.meta.js` 由 `node packages/userscript/build.mjs --release` 生成并随仓跟踪。

## 版本与最低支持

| 项                           | 值                                                                                                         | 说明                                                                                           |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 当前脚本版本                 | `0.4.5`（`package.json` 的 `version`，单一配置源）                                                         | banner 的 `@version` 与 `client_version` 同源                                                  |
| 插件协议版本                 | `1`（`X-Plugin-Protocol-Version`）                                                                         | 服务端版本闸门不匹配时返回 426/兼容                                                            |
| **最低支持的脚本版本**       | **`0.2.0`**                                                                                                | 更低版本只对接旧 GET 端点，**新协议下无法授权**；升级提示由 426 与面板文案兜底                 |
| 支持的平台                   | 洛谷（`www.luogu.com.cn` / `luogu.com.cn`）、QOJ（`qoj.ac`）、AtCoder（`atcoder.jp`）                      | `@match`、`@connect` 与平台键、站点 origins、同步上限统一来自共享协议包 `packages/oj-protocol` |
| 每次同步硬上限（服务端下发） | 洛谷 500 页 / 10000 条、每页 ≤20；QOJ 200 页 / 20000 条、每页 ≤100；AtCoder 2000 页 / 200000 条、每页 ≤100 | 超出上限直接报错，不静默截断                                                                   |

> 0.4.5 起同步开始请求可携带当前登录的 OJ 账号（可选 `account`，洛谷数字 UID / QOJ 与 AtCoder 用户名），后端首次记录并用于用户主页的公开 OJ 账号；该字段依赖后端支持，旧后端严格解码会拒绝未知字段。

> 默认构建只写 `packages/userscript/dist/`，绝不覆盖 `public/`。只有显式 `--release` 且 `package.json` 版本严格大于公开产物现有 `@version` 才会替换公开产物。

## 使用说明（面板与授权）

1. 在浏览器安装篡改猴（Tampermonkey），打开站内 `/userscript`（插件安装说明）安装脚本，或在脚本管理器中安装 `/userscript/jufe-algo-sync.user.js`。
2. 登录对应 OJ 页面（洛谷、QOJ 或 AtCoder）。页面右侧出现「JUFE 同步」小胶囊，点开面板后点「连接 JUFE Algo」打开授权页；在授权页确认平台（洛谷 / QOJ / AtCoder）并点「发起授权」，等待页面显示「已生效」。
3. 授权成功后返回 OJ 页面，脚本自动开始同步；面板显示同步进度、上次成功时间与可读失败原因。也可手动点「同步」立即开始；中断后再点会从服务端给的 `expected_page` 续传。
4. 自动同步只在洛谷、QOJ 或 AtCoder 页面打开时运行：打开页面判一次；页面可见期间每 30 分钟复查一次；页隐藏 / 关闭前补一次。间隔可选 0（关闭）/ 30 分钟 / 1 小时 / 2 小时 / 6 小时，默认 30 分钟；同一平台两次自动触发至少隔 30 分钟、每个 UTC 自然日最多自动触发 24 次；手动同步不受这两道节流限制。
5. 授权页通过 `window.open` 打开时由脚本带入当前 OJ 来源与平台；页面生成的 PKCE verifier 与一次性领取码只 postMessage 回白名单内的 OJ opener（`www.luogu.com.cn` / `luogu.com.cn`、`qoj.ac`、`atcoder.jp`），绝不把本站 origin 当 targetOrigin。

## 会话终态自愈

- 创建同步会话（`POST /api/plugin/sync-sessions`）新建返回 201；同一 `request_id` 重放或恢复返回 200。`PluginSyncSession.status` 为 `ACTIVE` / `DONE` / `TERMINATED`：只有 `ACTIVE` 且未过期的会话被重放时才返回非空 `session_token` 并轮换续期；终态或已过期（过期 `ACTIVE` 按 `TERMINATED` 返回）时 `session_token` 为空串，服务端不续期、不轮换、不新增运行记录。
- 脚本收到 `status` 非 `ACTIVE` 时抛 `SYNC_SESSION_ENDED`（不提交页、不把面板钉在最终错误态）：清掉持久化的 `request_id` 与内存 continuation，用新的 `request_id` 在同一轮自动重开一次；重试后仍终态则报错并保留已清理的旧 id。旧后端响应不带 `status` 时按 `ACTIVE` 兼容处理。
- 插件接口返回 401（设备令牌失效 / 授权被撤销）时清掉持久 `request_id`，下一轮换新 id，不复用已死授权对应的会话；人机验证 / 登录失效 / 账号不符仍立即停下，不自动重试。

## 页面解析与平台差异（src/ojpages.ts）

- **洛谷**：读取记录列表页 `_feInjection`（按登录 UID 与页码）；当前账号依次取当前页 HTML、`_uid` Cookie、再兜底请求首页。登录 UID 必须是正整数；别人或未登录页直接拒绝。语言名只由 `src/luoguLanguages.ts` 的目录映射为官方展示名（未知 ID 回落 `Others`）。
- **QOJ**：按语义锚点解析新旧模板，不依赖固定列号——提交号取 `/submission/{id}` 或首格，题号取 `/problem/{id}`，提交者取 `/user/profile/{encoded}` 或 `.uoj-username`（HTML 解码 + URL 解码，trim 后先精确、再忽略大小写比较）；判题优先 `uoj-score`（≥100 记 AC，其它分数 / 部分分记 `UNKNOWN`），否则看判题文本；语言按表头映射或已知语言语义识别，时间优先 `<time datetime>`，否则按 UTC+8 文本解析并转 UTC。`tbody` 可缺省；首页空表或单格 `colspan` 的 `None` / 无 / 空行返回空页（`hasNext=false`），其它页视为版面变化。请求 URL 与最终 URL 都校验 origin 为 `https://qoj.ac`、路径 `/submissions`、`page` 与 `submitter` 匹配；跨站、错页、登录、挑战页、账号不符分别抛明确错误。
- **AtCoder**：只请求 `https://atcoder.jp`。当前账号优先从当前页导航 / 菜单的 `/users/<name>` 识别，否则请求官方首页识别；登录页 / 挑战页给出明确错误。同步数据来源是官方用户历史页 `/users/{account}/history`：按出现顺序去重提取 `/contests/<contest>`（跳过 `archive`），逐场读取 `/contests/<contest>/submissions?f.User={account}`（多页时带 `page`）。表头 / 行内语义解析：题号取 `/contests/{contest}/tasks/{task}`，提交者取 `/users/{name}` 并校验等于授权账号，判题按 `label-success` 等类名 / 状态文本，语言保留原文，时间按 JST（`YYYY-MM-DD HH:mm:ss+0900` 或 `<time datetime>`）转 UTC；行内有 `/submissions/{id}` 用数字提交号，否则由 `contest + task + 提交时间 + 页内同元组序号` 生成稳定 id（超过 64 字符取短哈希）。多个 contest 的行拼成顺序数据流，按每页上限（100 条）切成逻辑页上报；空页视为该场结束，`remote_count` 报 0（未知）由 `has_next` 收尾；URL 校验 origin、路径、`page` 与 `f.User`。
- **抓取节流与重试**：下一页在上一页上报 / 限速等待期间预取，任意时刻在途 ≤2（1 个抓取 + 1 个串行上报）；单页网络 / 超时 / 暂时不可用按 500 / 1000 / 2000ms 退避重试最多 3 次；人机验证、登录失效、账号不符、解析失败不重试。
- **验证边界**：QOJ 新旧模板与 AtCoder 历史 / 提交页解析目前由夹具单测覆盖（`tests/pluginSyncOjPage.test.ts`、`tests/pluginSyncAtCoderPage.test.ts`），尚无真实登录页面的 DOM 实测；QOJ 新模板来自公开第三方夹具，部分分 / 非 100 分的判题按 `UNKNOWN` 保守处理。

## 权限与隐私红线

- **只读白名单 OJ 域名**：`https://www.luogu.com.cn`、`https://luogu.com.cn`、`https://qoj.ac`、`https://atcoder.jp`；所有请求地址由固定模板 + 已校验账号 / 页码构造，不跟随用户输入访问任意地址。
- **只读提交元数据**：提交号、题号 / 题名、判题结果、语言、提交时间；不读取、不解析、不上传代码内容或题解。
- **不读取 / 不写 Cookie**：`/api/plugin/*` 请求一律 `credentials: "omit"`（GM 适配层 `anonymous: true`）；OJ 页面的登录态由浏览器对白名单域名的请求自带，脚本不导出或上传 Cookie。
- **不写 localStorage**：device token 只在 GM 存储中按 `apiOrigin + platform` 分键保存（平台为 `LUOGU` / `QOJ` / `ATCODER`）；会话 token（30 分钟 TTL）只放内存；授权清理覆盖全部三个平台。
- **不打日志**：claim_code / plugin_code / device token / PKCE verifier / session token 明文不落 console、不进错误消息。
- **API 基址不写死在源码**：默认值由构建期从 `package.json` 注入；运行时可被 GM 键 `jufe-algo.api-origin` 覆盖，源码里没有任何 IP 字面量。
- **风控 / 登录失效绝不自动重试**：识别到人机验证、登录页、账号不符时停下并提示用户在浏览器里手动处理；不绕过任何验证。

## 目录

| 文件                    | 作用                                                                                                                                          |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/protocol.ts`       | 纯 HTTP 客户端：claim / token / sync-sessions（可带可选 `account`）/ pages / status + 中文错误映射 + digest + `PluginSyncSession.status` 解析 |
| `src/config.ts`         | 构建期注入的 `DEFAULT_API_ORIGIN` / `USERSCRIPT_VERSION`（build.mjs 的 esbuild define）                                                       |
| `src/gm.ts`             | Tampermonkey 适配：GM 存储（缺失降级内存，**绝不用 localStorage**）、device token 按 `apiOrigin + platform` 分键、`GM_xmlhttpRequest → fetch` |
| `src/auth.ts`           | 授权流程：PKCE、打开 `/plugin/authorize`、接收授权页 postMessage、claim 轮询、token 落 GM；平台接受 `LUOGU` / `QOJ` / `ATCODER`               |
| `src/ojpages.ts`        | 洛谷 / QOJ / AtCoder 的当前账号识别、页面解析与分页数据源（AtCoder 由历史页 + 分场提交页拼逻辑页）                                            |
| `src/luoguLanguages.ts` | 洛谷语言数字 ID → 官方展示名（唯一维护点；保留停用语言，未知 ID 回落 `Others`）                                                               |
| `src/sync.ts`           | 同步状态机：start → page → status、断点续传、restart 上限 3、page_delay 节流、暂停 / 取消、终态 `SYNC_SESSION_ENDED`                          |
| `src/ui.ts`             | 进度面板（Shadow DOM）：状态、进度条、主按钮、自动同步间隔（0=关闭 / 30 分钟 ~ 6 小时）、上次成功、失败原因、忘记授权                         |
| `src/autosync.ts`       | 自动同步间隔 / 节流 / 页面生命周期（假时钟可测）：30 分钟复查、隐藏 / 关闭前补一次、同平台 ≥30 分钟、每天 ≤24 次                              |
| `src/index.ts`          | 入口串联：平台识别（`www.luogu.com.cn` / `luogu.com.cn` / `qoj.ac` / `atcoder.jp`）、GM 装配、自动同步、面板动作、会话终态自愈、message 监听  |
| `src/update.ts`         | 面板「检查更新」与 `@updateURL` 版本比对                                                                                                      |
| `scripts/simulate.mjs`  | 模拟全链路（不进生产打包）：fake plugin server + 洛谷 / QOJ 页面夹具；覆盖授权、同步、重试、自动同步与节流                                    |
| `scripts/sim-entry.ts`  | 模拟脚本的打包入口（只 re-export 真实模块）                                                                                                   |
| `tests/`                | Vitest 单测：协议 / 授权 / 同步状态机 / 自动同步 / 页面解析 / 面板 / 运行时接线，由根 `npm run test` 执行                                     |
| `build.mjs`             | esbuild 构建：banner（含三平台 `@match` / `@connect`）+ 单文件 IIFE + 产物断言 + 版本闸门                                                     |
| `package.json`          | `version` 与 `userscript.apiOrigin` 是**单一配置源**                                                                                          |

## 命令

```bash
# 本包严格类型检查（tsconfig.json 含 noUnusedLocals 等；根 npm run type-check 经
# tsconfig.userscript-tests.json 检查 tests 及导入的 src，但不启用这些未用项检查）
node node_modules/typescript/bin/tsc -p packages/userscript/tsconfig.json

# 本包单测（根 npm run test 也会一起跑）
npx vitest run packages/userscript/tests --pool=threads

# 默认构建：只写 packages/userscript/dist/，绝不改动 public 产物
node packages/userscript/build.mjs

# CI / 本地自检：构建 + 断言，不落盘、不碰 public
node packages/userscript/build.mjs --check

# 模拟全链路（洛谷 / QOJ 夹具）
node packages/userscript/scripts/simulate.mjs

# 发布：覆盖 public/userscript/ 的 .user.js 与 .meta.js（需先 bump 版本）
node packages/userscript/build.mjs --release
```

本机 Node 需在 `engines: >=22.12 <23`（仓库 `.nvmrc` = 22.23.5）。模拟脚本的中间产物写到 `node_modules/.cache/jufe-algo-userscript-sim/`（已被忽略）。

### 为什么默认不写 public

`public/userscript/jufe-algo-sync.user.js` 是已发布产物（当前 0.4.5），由源码 `--release` 生成；默认构建留在 `packages/userscript/dist/`（该目录被根 `dist` 规则忽略）。`--release` 有两道闸：现有 public 产物必须仍是 IIFE + 带 `@version`；`package.json` 的 version 必须严格大于现有 public 产物 `@version`。

### 构建断言（`--check` 与真实构建都会跑）

- 产物以 `// ==UserScript==` 开头，含 `@version <package.json version>`
- 是 IIFE，没有 ESM `import/export` 残留
- 含 `/api/plugin/claims`、`/api/plugin/tokens`、`/api/plugin/sync-sessions`、`X-Plugin-Protocol-Version`
- 含 `X-Plugin-Token`、`X-Plugin-Session-Token`
- 含授权页消息类型 `jufe-algo:plugin-pkce` / `jufe-algo:plugin-claim`
- 含注入的 API 基址；覆盖 `https://atcoder.jp/*` 与 `// @connect      atcoder.jp`
- 没有 `localStorage` 读写、没有 `document.cookie =` 写入
- 若 `public/userscript/` 已有产物且版本与 `package.json` 相同，`--check` 还要求 `.user.js` / `.meta.js` 与当前源码构建逐字节一致（改了脚本源码需 bump 版本并 `--release` 重新发布）

## 协议层（src/protocol.ts）

契约源：后端 `api/openapi/public.yaml` 的 `/api/plugin/*`、前端生成类型 `src/api/gen/types.ts` 的 `Plugin*` 段。

| 方法                | HTTP                                        | Header                              | 备注                                                                                                      |
| ------------------- | ------------------------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `claim`             | `POST /api/plugin/claims`                   | 协议版本                            | body `{claim_code}`；200 一次性 `plugin_code`                                                             |
| `exchangeToken`     | `POST /api/plugin/tokens`                   | 协议版本                            | body `{code, code_verifier, client_kind, client_version, risk_version?}`；200 device token                |
| `createSyncSession` | `POST /api/plugin/sync-sessions`            | 协议版本 + `X-Plugin-Token`         | body 可选 `account`；201 新建 / 200 重放或恢复；返回 `status`、`session_token`（终态为空串）与 `Location` |
| `submitPage`        | `POST /api/plugin/sync-sessions/{id}/pages` | 协议版本 + `X-Plugin-Session-Token` | 重复页 `duplicated=true`                                                                                  |
| `getSyncSession`    | `GET /api/plugin/sync-sessions/{id}`        | 协议版本 + `X-Plugin-Session-Token` | 完成后可幂等读取                                                                                          |

### 错误映射（401 / 409 / 422 / 426 / 429 → 中文）

失败统一抛 `PluginApiError`，`message` 是可直接展示的中文（`toUserMessage()` 兜底）：优先用服务端 `problem.detail`，无 detail 时按状态码给中文兜底；401 引导重新授权、426 引导升级插件、429 带 `Retry-After` 秒数；`status` / `code` / `traceId` / `retryAfterSeconds` 保留给 UI 分支。**409 + `SYNC_RESTART_EXCEEDED`**：固定提示「同步重启次数已达上限…请稍后再试」，必须终止同步，**不自动重试**。

### 分页 digest（服务端逐字节复核）

`computePageDigest(records)` 的输出是**小写 hex SHA-256**，输入是 UTF-8 字符串：

```text
按 records 顺序，每条记录输出：
  external_submit_id + U+001F + problem_key + U+001F + verdict + U+001F + String(Date.parse(submitted_at))
记录之间用 U+001E 连接，最后不加分隔符。
```

可选字段（`problem_name` / `language` / `contest_id` / `solved`）**不参与** digest。`submitPage` 不传 `digest` 时由本层计算；传了则只做格式校验（重扫 / 重放复用同一摘要）。

## 授权流程（src/auth.ts + 授权页协作）

1. 脚本 `window.open` 打开 `${apiOrigin}/plugin/authorize?origin=<当前 OJ origin>&platform=<LUOGU|QOJ|ATCODER>`；
2. 用户在页面选平台点「发起授权」；页面自己生成 PKCE 对，提交 `code_challenge`，拿到 `authorization_url` + `claim_code`；
3. 页面把 verifier（`jufe-algo:plugin-pkce`）与 `claim_code`（`jufe-algo:plugin-claim`）postMessage 给 opener（洛谷 / QOJ / AtCoder 页面）：`targetOrigin` 只能取 `src/shared/oj/pluginBridge.ts` 的白名单（来自共享协议 `PLUGIN_SITE_ORIGINS`：`www.luogu.com.cn` / `luogu.com.cn`、`qoj.ac`、`atcoder.jp`），绝不能用本站 origin；
4. 脚本校验 `event.origin === apiOrigin` + 平台 + 载荷形状后，用 claim_code 走 claim 轮询领取一次性 code，再用页面 verifier `POST /api/plugin/tokens` 换 device token；
5. device token 按 `apiOrigin + platform` 分键存 GM；claim_code 只存内存。手工粘贴领取码仍是兜底通道（`submitClaimCode`）。

## 同步语义（src/sync.ts）

1. `POST sync-sessions` 新建 = 201、同 `request_id` 重放 / 断点恢复 = 200；`expected_page` 是续传起点。终态 / 过期重放只返回状态与空 token，由 `index.ts` 清旧 `request_id` 并换新 id 重开（最多一次）。
2. 分页 **1-based**；每页之后看 `receipt.next_expected_page` 继续，`completed=true` 即结束。
3. `next_expected_page === 1` 且本次 `page > 1` → 服务端判定页面内容变化，**从第 1 页重扫**（客户端最多 3 次，`PLUGIN_MAX_SYNC_RESTARTS`）；`sessions.generation` 是绑定代次，restart 由 `pages.restart` 承载，客户端不发送 / 不维护 generation。
4. 收到 409 + `SYNC_RESTART_EXCEEDED` → 立即终止并提示稍后再试。
5. 同一平台已有会话时，新 start 要等旧会话 **2 分钟无进展**才可替换，否则返回 **409**（忙），不自动狂点。
6. 会话 30 分钟 TTL；中断后重新点「同步」从服务端 `expected_page` 继续（request_id 持久化到 GM）。
7. 页间按 `page_delay_seconds` 限速：两次上报的请求起点间隔 ≥ 该值；等待期间预取下一页，抓取与等待 / 上报重叠（在途 ≤2）；暂停 / 取消在每页开始前检查。
8. `remote_count`：洛谷读页面自带的总数；QOJ 没有总数，单页时用条数、多页时声明 0（未知）；AtCoder 多场汇总没有单一总数，声明 0（未知），由逐页 `has_next` 收尾。估小会被服务端按 `remote_count` 提前判完成而截断数据。
9. 同步开始时把 `discoverOjAccount` 识别到的当前登录账号作为可选 `account` 上报（洛谷数字 UID；QOJ / AtCoder 用户名），缺省或空串不发送。授权尚未记录时后端首次写入；同一账号重复上报幂等（QOJ / AtCoder 忽略大小写）；已记录不同账号返回 422，需先撤销或解除该平台授权后重新授权；格式非法返回 400。记录的账号只在授权生效期间作为公开 OJ 账号出现在用户主页。旧版插件不发送该字段仍可同步，只是主页不显示插件平台账号。

## 测试口径与验证边界

- 根 `npm run test` 的 Vitest 覆盖（本包测试位于 `packages/userscript/tests/`，由 `vitest.config.ts` 与 `tsconfig.userscript-tests.json` 纳入）：`pluginSyncOjPage.test.ts`（洛谷解析与语言目录、QOJ 新旧模板语义解析、空页、解码用户名、`uoj-score` 与文本判题、时间、URL 校验、发现账号、退避重试与不重试边界）、`pluginSyncAtCoderPage.test.ts`（当前用户与历史页、提交页表头 / 无表头语义、判题 / 语言 / 时间、无数字提交号稳定 id、URL 校验、多 contest 逻辑分页、空页、prefetch / reset、重试边界、断点恢复）、`autoSyncOptions.test.ts`（间隔档位与旧存值归一、到期判定、客户端节流、页面生命周期）、`autoSyncRuntime.test.ts`（运行时接线与停摆原因）、`syncPacing.test.ts`（页序与限速、在途上限、重扫/restart）、`syncAccount.test.ts`（同步开始上报 `account` 的请求体、缺省与格式边界）、`syncSessionSelfHeal.test.ts`（终态重放自愈最多一次、401 清 id、ACTIVE 重放续传、旧后端无 status 兼容、协议解析）、`pluginSyncUi.test.ts`（面板主按钮、自动同步选项与停摆提示、更新入口、上次同步/吸附/自动收起）、`pluginSyncUserscript.test.ts`（digest、协议错误映射、授权页消息与 claim 轮询、完整授权、同步状态机）；web 侧另有 `src/shared/oj/__tests__/catalog.test.ts`（共享协议与前端目录 / 脚本配额一致）、`pluginBridge.test.ts`（授权页 opener 白名单）、`userscriptVersion.test.ts` / `userscriptSource.test.ts`（版本同源、公共产物不残留旧消息 / 废弃路由、凭据边界与安装产物读取）。
- `node packages/userscript/build.mjs --check` 验证 banner、IIFE、关键端点 / 头 / 消息类型、注入基址、AtCoder `@match` / `@connect` 与无 localStorage / Cookie 写入；public 版本与源码相同时还会逐字节比对已发布产物。
- `node packages/userscript/scripts/simulate.mjs` 用 fake plugin server + 洛谷 / QOJ 页面夹具跑全链路（授权、分页、重放、重扫、错误分支、自动同步、节流与预取）。
- **未声称已验证**：真实浏览器在洛谷 / QOJ / AtCoder 登录态下的端到端点击验收、真实 QOJ 新模板与 AtCoder 登录页 DOM 实测均未在本仓自动化中跑通；夹具通过不等于线上页面结构与选择器已实测。
