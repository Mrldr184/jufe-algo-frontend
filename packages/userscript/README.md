# packages/userscript

洛谷 / QOJ 浏览器油猴脚本（JUFE Algo 提交同步）的源码、构建与模拟验证。

**当前进度（2026-12-09，W3d-07/08）**：协议层、授权（claim → token）、同步状态机
（start → page → status）、洛谷/QOJ 页面解析、进度面板与入口串联全部落地；
本包产出**带完整 banner 的单文件 IIFE**。真实浏览器（洛谷 + QOJ）的授权/同步验收
仍归负责人手工执行，本仓库只提供构建产物、单测与模拟全链路证据。

## 版本与最低支持

| 项                     | 值                                                           | 说明                                                                           |
| ---------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| 当前脚本版本           | `0.4.2`（`package.json` 的 `version`，单一配置源）           | banner 的 `@version` 与 `client_version` 同源                                  |
| 插件协议版本           | `1`（`X-Plugin-Protocol-Version`）                           | 服务端版本闸门不匹配时返回 426/兼容                                            |
| **最低支持的脚本版本** | **`0.2.0`**                                                  | 更低版本只对接旧 GET 端点，**新协议下无法授权**；升级提示由 426 与面板文案兜底 |
| 支持的平台             | 洛谷（`www.luogu.com.cn` / `luogu.com.cn`）、QOJ（`qoj.ac`） | `@match` 与 OJ origin 白名单一致                                               |

> `public/userscript/jufe-algo-sync.user.js` 由源码 `--release` 生成（当前 0.4.2）；默认构建
> 绝不覆盖它，只有显式 `--release` 且版本号严格递增才会替换（见下文「发布」）。

## 目录

| 文件                    | 作用                                                                                                                      |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `src/protocol.ts`       | 纯 HTTP 客户端：claim / token / sync-sessions / pages / status + 中文错误映射 + I-166 digest                              |
| `src/config.ts`         | 构建期注入的 `DEFAULT_API_ORIGIN` / `USERSCRIPT_VERSION`（build.mjs 的 esbuild define）                                   |
| `src/gm.ts`             | Tampermonkey 适配：GM 存储（缺失降级内存，**绝不用 localStorage**）、device token 分键持久化、`GM_xmlhttpRequest → fetch` |
| `src/auth.ts`           | 授权流程：创建 PKCE、打开 `/plugin/authorize`、接收授权页 postMessage、claim 轮询、token 落 GM                            |
| `src/ojpages.ts`        | 洛谷 / QOJ 页面解析（`_feInjection` / QOJ 表格）+ OJ 数据源（只读第 1 页估页数、预取、5xx 退避重试）                      |
| `src/luoguLanguages.ts` | 洛谷语言数字 ID → 官方展示名（唯一维护点；保留停用语言，未知 ID 回落 `Others`）                                           |
| `src/sync.ts`           | 同步状态机：start → page → status、断点续传、restart（I-167）、page_delay 节流、暂停/取消、失败提示                       |
| `src/ui.ts`             | 进度面板（Shadow DOM）：状态、进度条、主按钮、自动同步间隔（0=关闭 / 30 分钟 ~ 6 小时）、忘记授权                         |
| `src/autosync.ts`       | 自动同步的间隔/节流/页面生命周期（假时钟可测）：30 分钟复查、隐藏/关闭前补一次、每天 ≤24 次                               |
| `src/index.ts`          | 入口串联：平台识别、GM 装配、自动同步、面板动作、message 监听                                                             |
| `scripts/simulate.mjs`  | **模拟全链路**（不进生产打包）：fake plugin server + mock OJ 页面，覆盖 81 项断言（含 39 页提速/突发对比）                |
| `scripts/sim-entry.ts`  | 模拟脚本的打包入口（只 re-export 真实模块）                                                                               |
| `build.mjs`             | esbuild 构建：banner + 单文件 IIFE + 产物断言 + 版本闸门                                                                  |
| `package.json`          | `version` 与 `userscript.apiOrigin` 是**单一配置源**                                                                      |

### 洛谷语言目录（src/luoguLanguages.ts）

洛谷语言 ID → 展示名只在 `src/luoguLanguages.ts` 维护，`src/ojpages.ts` 只调用查询函数。增删语言只改这个目录并重建发布产物；目录保留停用项（历史提交仍可能出现），未知 ID 回落 `Others`，不阻断同步。

## 命令

```bash

# 本包类型检查（根仓库的 npm run type-check 不覆盖 packages/）

node node_modules/typescript/bin/tsc -p packages/userscript/tsconfig.json

# 默认构建：只写 packages/userscript/dist/，绝不改动 public 产物

node packages/userscript/build.mjs

# CI / 本地自检：构建 + 断言，不落盘、不碰 public

node packages/userscript/build.mjs --check

# 模拟全链路（claim → token → start → page → status + 失败分支）

node packages/userscript/scripts/simulate.mjs

# 发布：覆盖 public/userscript/ 的 .user.js 与 .meta.js（需先 bump 版本）

node packages/userscript/build.mjs --release
```

本机 Node 22 在仓库外：`<workspace>/.tmp/w0-smoke/node22/node.exe`（`engines: >=22.12 <23`）。
模拟脚本的中间产物写到 `node_modules/.cache/jufe-algo-userscript-sim/`（已被 git/eslint/prettier 忽略）。

### 为什么默认不写 public

`public/userscript/jufe-algo-sync.user.js` 现在由源码构建发布；早期 W0-08 源码考古留下的
0.1.5 oracle 已被 0.3.1 产物替换。默认构建仍一律留在 `packages/userscript/dist/`（该目录被根 `dist` 规则 gitignore），
只有 `--release` 才更新 public 产物。

`--release` 才会覆盖 public 产物，并且有两道闸：

1. 现有 public 产物必须仍是 IIFE + 带 `@version`（防止把已发布产物写坏后继续发版）；
2. `package.json` 的 version **必须大于** public 产物现有 `@version`（否则已安装用户不会收到更新）。

### 构建断言（`--check` 与真实构建都会跑）

- 产物以 `// ==UserScript==` 开头，含 `@version <package.json version>`
- 是 IIFE，没有 ESM `import/export` 残留
- 含 `/api/plugin/claims`、`/api/plugin/tokens`、`/api/plugin/sync-sessions`、`X-Plugin-Protocol-Version`
- 含 `X-Plugin-Token`、`X-Plugin-Session-Token`
- 含授权页消息类型 `jufe-algo:plugin-pkce` / `jufe-algo:plugin-claim`
- 含注入的 API 基址；没有 `localStorage.*Item` 读写、没有 `document.cookie =` 写入

## 协议层（src/protocol.ts）

契约源：后端 `api/openapi/public.yaml` 的 `/api/plugin/*`、前端生成类型
`src/api/gen/types.ts` 的 `Plugin*` 段、业务规格 `docs/架构重构/08-§2.8/§2.9`。

| 方法                | HTTP                                        | Header                              | 备注                                                                                       |
| ------------------- | ------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------ |
| `claim`             | `POST /api/plugin/claims`                   | 协议版本                            | body `{claim_code}`；200 一次性 `plugin_code`                                              |
| `exchangeToken`     | `POST /api/plugin/tokens`                   | 协议版本                            | body `{code, code_verifier, client_kind, client_version, risk_version?}`；200 device token |
| `createSyncSession` | `POST /api/plugin/sync-sessions`            | 协议版本 + `X-Plugin-Token`         | 201 新建 / 200 重放；返回 `replayed` 与 `Location`                                         |
| `submitPage`        | `POST /api/plugin/sync-sessions/{id}/pages` | 协议版本 + `X-Plugin-Session-Token` | 重复页 `duplicated=true`                                                                   |
| `getSyncSession`    | `GET /api/plugin/sync-sessions/{id}`        | 协议版本 + `X-Plugin-Session-Token` | 完成后可幂等读取                                                                           |

### 红线

- **不读 Cookie、不写 Cookie**：`/api/plugin/*` 是公开接口，请求一律 `credentials: "omit"`
  （GM 适配层 `anonymous: true`）。OJ 页面抓取是另一条通道（同源 fetch 带 Cookie，仅限白名单 origin）。
- **不写 localStorage**：device token 持久化走 `GM_setValue/GM_getValue`；会话 token（30min TTL）只放内存。
- **不打日志**：claim_code / plugin_code / device token / verifier 明文不落 console、不进错误消息。
- **API 基址不写死在源码**：默认值由构建期从 `package.json` 注入；运行时可被
  GM 键 `jufe-algo.api-origin` 覆盖（部署迁移用），源码里没有任何 IP 字面量。

### 错误映射（401 / 409 / 422 / 426 / 429 → 中文）

失败统一抛 `PluginApiError`，`message` 是可直接展示的中文（`toUserMessage()` 兜底）：

- 优先用服务端 `problem.detail`（后端本来就是面向用户的中文），前置动作名（如「创建同步会话失败：…」）
- 无 detail 时按状态码给中文兜底；401 引导重新授权、426 引导升级插件、429 带 `Retry-After` 秒数
- `status` / `code` / `traceId` / `retryAfterSeconds` 保留给 UI 分支
- **409 + `SYNC_RESTART_EXCEEDED`**：固定提示「同步重启次数已达上限…请稍后再试」，可用
  `isSyncRestartExceeded(error)` 判定；此时必须终止同步，**不自动重试**

### 分页 digest（I-166，服务端逐字节复核）

`computePageDigest(records)` 的输出是**小写 hex SHA-256**，输入是 UTF-8 字符串：

```text
按 records 顺序，每条记录输出：
  external_submit_id + U+001F + problem_key + U+001F + verdict + U+001F + String(Date.parse(submitted_at))
记录之间用 U+001E 连接，最后不加分隔符。
```

可选字段（`problem_name` / `language` / `contest_id` / `solved`）**不参与** digest。
`submitPage` 不传 `digest` 时由本层计算；传了则只做格式校验（重扫/重放复用同一摘要）。
`scripts/simulate.mjs` 用独立实现复核（不 import 被测代码），保证「脚本与服务端同一实现」。

## 授权流程（src/auth.ts + 授权页协作，I-172 修复）

1. 脚本 `window.open` 打开 `${apiOrigin}/plugin/authorize?origin=<当前洛谷/QOJ origin>`；
2. 用户在页面选平台点「发起授权」；**页面自己生成 PKCE 对**，提交 `code_challenge`，
   拿到 `authorization_url` + `claim_code`；
3. 页面把 **verifier**（`jufe-algo:plugin-pkce`）与 **claim_code**
   （`jufe-algo:plugin-claim`）postMessage 给 **opener（洛谷/QOJ）**：
   `targetOrigin` 只能取 `src/shared/utils/pluginSync.ts` 的 opener 白名单
   （query.origin → document.referrer → 平台候选），**绝不能用 JUFE 本站 origin**；
4. 脚本校验 `event.origin === apiOrigin` + 平台 + 载荷形状后，用 claim_code 走
   **claim 轮询**（约 1.5s，08 §2.9-6）领取一次性 code，再用页面 verifier
   `POST /api/plugin/tokens` 换 device token；
5. device token 按 `apiOrigin + platform` 分键存 GM；claim_code 只存内存。

手工粘贴领取码仍是兜底通道（`submitClaimCode`）；两条路径最终都用页面 verifier 换 token。

## 同步语义（src/sync.ts）

1. `POST sync-sessions` 新建 = 201、同 `request_id` 重放/断点恢复 = 200；`expected_page` 是续传起点。
2. 分页 **1-based**；每页之后看 `receipt.next_expected_page` 继续，`completed=true` 即结束。
3. `next_expected_page === 1` 且本次 `page > 1` → 服务端判定页面内容变化，**从第 1 页重扫**
   （客户端最多 3 次，`PLUGIN_MAX_SYNC_RESTARTS`）。I-167：`sessions.generation` 是绑定代次，
   不承载重启计数；restart 由 `pages.restart` 承载，客户端不发送/不维护 generation。
4. 收到 409 + `SYNC_RESTART_EXCEEDED` → 立即终止并提示稍后再试。
5. 同一平台已有会话时，新 start 要等旧会话 **2 分钟无进展**才可替换，否则返回 **409**（忙），提示「稍后再试」，不自动狂点。
6. 触发平台风控/人机验证（QOJ Challenge）时**不自动重试**，需学生先在平台手动完成验证。
7. 会话 30 分钟 TTL；中断后重新点「同步」从服务端 `expected_page` 继续（request_id 持久化到 GM）。
8. 自动同步**只在平台页面开着时**发生（服务端不存 OJ 密码，没有后台定时抓）：
   打开页面判一次、可见期间每 **30 分钟**复查一次、页隐藏/关闭前补一次。
   间隔可选 **0（关闭）/ 30 分钟 / 1 小时 / 2 小时 / 6 小时**，默认 30 分钟；
   旧存值（0 或 6~12 小时）读时换算成分钟（0 仍是关闭，7~12 小时就近落到 6 小时档）。
   客户端节流：同一平台 ≥30 分钟一次、每天 ≤24 次，正在同步时不重入（手动同步不受限）。
9. 页间按 `page_delay_seconds` 限速：**两次上报的请求起点间隔 ≥ 该值**。等待期间预取下一页，
   抓取与等待/上报重叠（同一时刻在途 ≤2：1 个抓取 + 1 个串行上报）；暂停/取消在每页开始前检查，
   暂停返回 continuation。
10. 抓取不再「先扫完全部页再上报」：`remote_count` 只读第 1 页（洛谷用页面自带 `count`；
    QOJ 没有总数时声明 0，靠 `has_next` 收尾）。单页失败按 500/1000/2000ms 指数退避重试 3 次；
    人机验证/登录失效/账号不符**不重试**。

> 已知协议缺口：新协议不下发「授权时绑定的 OJ 账号」，脚本只能校验「页面内提交者 ==
> 当前登录账号」（解析器强制），无法与 JUFE 绑定账号比对；服务端按 device token 归属落库。
> QOJ 每页条数与 `remote_count / per_page` 的严格关系也需对真后端复跑确认。二者列入未决项。

## 模拟全链路（W3d-07）

```bash
node packages/userscript/scripts/simulate.mjs
```

- 真实 HTTP fake server 按 `public.yaml` 实现 claim/token/sync-sessions/pages/status；
- mock OJ 页面：洛谷 `_feInjection` JSON、QOJ HTML 表格（真实解析器）；
- 覆盖：授权页 postMessage（origin/平台/载荷）、claim → token、start → page → status、
  断点续传/重放 200、restart 重扫、401/426/429/409/422、digest 独立复核、自动同步间隔、
  `remote_count` 只读第 1 页、单页退避重试、39 页墙钟与突发峰值对比；
- 退出码 0 = 全过（当前 81/81）；失败逐条打印并以 1 退出。
- 全量跑约 1.5~2 分钟：提速对比段用 `page_delay=1s` 的真实节流、单页 HTML 1s、上报 0.2s
  同时跑「改造前模型（预扫 + 死等）」与「改造后（预取重叠）」，两个模型共用同一 mock 数据与同一 runSync。
- **对真后端复跑**（B3 `/api/plugin/sync-sessions` 合并后）是未决项，交回 Lead。

## 未决 / 下一块

- **真实浏览器验收**：洛谷 + QOJ 的授权、分页、断点、撤销 fail-closed（负责人手工）。
- **对真后端复跑**：把 fake server 换成真后端（B3 合并后），确认 `remote_count/per_page`
  校验口径、restart 上限与 `SYNC_RESTART_EXCEEDED` 文案。
- **授权账号一致性**：协议未下发绑定 OJ 账号，QOJ 首次同步的「当前账号 == 授权账号」只能做页面级校验。
- **发布**：`--release` 覆盖 `public/userscript/` 的 `.user.js` 与 `.meta.js`（默认构建只写 `dist/`）；当前版本 **0.4.2**，产物与源码 fresh build 逐字节一致。
- **CI**：根 `npm run lint` / `format:check` / `test` 已覆盖本包源码与测试（测试在
  `src/shared/utils/__tests__/pluginSync*.test.ts`）；根 `build` 只打包 `src/` 应用、不构建本包。
  把 `node packages/userscript/build.mjs --check` 接进 CI 属于仓库级调整，本块未改 CI。
