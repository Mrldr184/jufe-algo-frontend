# packages/userscript

洛谷 / QOJ / AtCoder 浏览器油猴脚本（JUFE Algo 提交同步）的源码、构建与模拟验证。当前脚本版本 **0.5.0**，由 [`package.json`](package.json) 的 `version` 单一配置源驱动；公开安装产物 `public/userscript/jufe-algo-sync.user.js` 与 `jufe-algo-sync.meta.js` 由 `node packages/userscript/build.mjs --release` 生成并随仓跟踪。

这份 README 按「先会用、再能改」组织：先看用户流程和状态机，10 分钟能顺着源码读一遍；要改文案、错误分类、平台或协议时直接跳「改动指引」。

## 版本与最低支持

| 项                           | 值                                                                                                         | 说明                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| 当前脚本版本                 | `0.5.0`（`package.json` 的 `version`，单一配置源）                                                         | banner 的 `@version` 与 `client_version` 同源                                                   |
| 插件协议版本                 | `1`（`X-Plugin-Protocol-Version`）                                                                         | 服务端版本闸门不匹配时返回 426                                                                  |
| **最低支持的脚本版本**       | **`0.2.0`**                                                                                                | 更低版本只对接旧 GET 端点，新协议下无法授权；升级提示由 426 与面板文案兜底                      |
| 支持的平台                   | 洛谷（`www.luogu.com.cn` / `luogu.com.cn`）、QOJ（`qoj.ac`）、AtCoder（`atcoder.jp`）                      | `@match`、`@connect` 与平台键、站点 origins、同步上限统一来自 `packages/oj-protocol`            |
| 每次同步硬上限（服务端下发） | 洛谷 500 页 / 10000 条、每页 ≤20；QOJ 200 页 / 20000 条、每页 ≤100；AtCoder 2000 页 / 200000 条、每页 ≤100 | 超出上限直接报错，不静默截断                                                                    |
| 设备授权                     | **永久有效**（撤销或解绑前持续可用）                                                                       | `POST /api/plugin/tokens` 仍返回兼容字段 `expires_at`（固定远未来字符串），脚本不据此判断有效期 |
| 同步会话                     | 30 分钟 TTL（与设备授权无关）                                                                              | 中断后重开可从服务端 `expected_page` 续传                                                       |
| 风险协议版本                 | `2026-12-04-v1`（`PLUGIN_RISK_VERSION`）                                                                   | 与授权页 / 后端一致；不一致 422 要求重新确认授权                                                |

> 同步开始请求可携带当前登录的 OJ 账号（可选 `account`：洛谷数字 UID / QOJ 与 AtCoder 用户名），后端首次记录并用于用户主页的公开 OJ 账号；已记录不同账号时返回 422（账号不一致）。该字段依赖后端支持。
>
> 默认构建只写 `packages/userscript/dist/`，绝不覆盖 `public/`。只有显式 `--release` 且 `package.json` 版本严格大于公开产物现有 `@version` 才会替换公开产物。

## 用户流程（一眼看懂）

1. 在浏览器安装篡改猴（Tampermonkey），打开站内 `/userscript` 安装脚本，或直接安装 `/userscript/jufe-algo-sync.user.js`。
2. 登录对应 OJ 页面（洛谷 / QOJ / AtCoder）。页面右侧出现「JUFE 同步」胶囊，点开面板。**首次未连接**时面板直接显示三步引导与隐私说明：
   - ① 在当前页面登录平台；
   - ② 点下方「连接 JUFE Algo」，在弹出页点「发起授权」；
   - ③ 回到本页会立即开始同步；
   - 只读取提交记录（题号 / 结果 / 语言 / 时间），不上传代码、不读取密码。
3. 授权成功后回到 OJ 页面，脚本会立即开始一次同步。面板显示进度（第 X/Y 页、已上传条数）与「同步时请保持本页打开。」，主按钮是「暂停」；已连接但未同步时，主按钮是「立即同步」，提示「已连接。点『立即同步』开始同步；开启自动同步后，打开页面会按所选间隔检查（最短 30 分钟一次，每天最多 24 次）。」。
4. 同步完成后显示成功反馈（本次上传条数 / 页数），2.5 秒后只是面板在界面上自动收起；同步状态仍为已完成，再次打开面板主按钮是「再次同步」。
5. 同步会话失效或过期（离开页面 / 超过 30 分钟）时，脚本会先清 `request_id` 自动重开一次；只有这次重开仍失败，才进入中性中断态：胶囊回到中性可操作态，面板提示「上次同步未完成（离开页面或超过 30 分钟），不影响授权；开启自动同步时，下次打开页面会按间隔检查并继续，也可点『继续同步』。」，主按钮是「继续同步」。**不提示重新授权**。
6. 真错误按原因给下一步：未登录、人机验证（不自动重试）、账号不一致、页面结构变化、网络超时、426 脚本过旧、授权失效/撤销、restart/limit 上限等；错误态用颜色区分，下方给出下一步，并保留「检查更新」次级入口。
7. 面板底部「清除本机连接」只清除本机保存的连接；要彻底撤销请到网页「管理授权」页撤销该设备。

```mermaid
flowchart TD
  A[打开洛谷/QOJ/AtCoder 页面] --> B{本机已保存连接?}
  B -- 否 --> C[面板显示三步引导 + 隐私说明]
  C --> D[点「连接 JUFE Algo」打开授权页]
  D --> E[授权页点「发起授权」并确认平台]
  E --> F[postMessage 交回 verifier 与领取码]
  F --> G[claim 轮询 + PKCE 换 device token]
  G --> H[token 仅存 GM 存储（永久有效至撤销/解绑）]
  H --> I[授权完成：立即开始一次同步]
  B -- 是 --> J{开启自动同步且到间隔?}
  J -- 是 --> I
  J -- 否 --> K[面板显示已连接未同步 / 立即同步]
  I --> L[start → 逐页上报 → 读取最终状态]
  L -- 完成 --> M[成功反馈；2.5s 后仅界面收起，状态仍为已完成]
  L -- 会话失效/过期 --> N[清 request_id 自动重开一次]
  N -- 成功 --> L
  N -- 仍失败 --> O[中性 interrupted：继续同步，不影响授权]
  L -- 授权失效/撤销 --> P[清本机 token：点「连接 JUFE Algo」重新连接]
  L -- 真错误 --> Q[错误颜色 + 原因 + 下一步；可检查更新]
```

## 阅读顺序（源码导读）

按这个顺序读，一次只理解一个状态机：

| 顺序 | 文件                                 | 先读什么 / 负责什么                                                                                                            |
| ---- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| 1    | [`src/index.ts`](src/index.ts)       | 装配与触发：平台识别、GM/协议/授权/面板/自动同步接线、401 自愈与清除连接入口                                                   |
| 2    | [`src/auth.ts`](src/auth.ts)         | 授权状态机：打开授权页、校验 postMessage、以领取码轮询 claim、PKCE 换 token 并落 GM                                            |
| 3    | [`src/sync.ts`](src/sync.ts)         | 同步状态机与错误分类：start → pages → status、断点/restart/限速/暂停、`describeSyncError` 原因 + 下一步                        |
| 4    | [`src/protocol.ts`](src/protocol.ts) | HTTP 契约：URL/Header、`PluginApiError`、按请求凭证类型标注 `credential`、401 码分类辅助函数、digest                           |
| 5    | [`src/ojpages.ts`](src/ojpages.ts)   | 页面抓取入口：洛谷/QOJ/AtCoder 账号识别、页面解析、分页数据源、单页退避重试（实现拆在 `src/ojpages/`）                         |
| 6    | [`src/autosync.ts`](src/autosync.ts) | 自动同步决策：间隔、节流、页面生命周期（假时钟可测）                                                                           |
| 7    | [`src/ui.ts`](src/ui.ts)             | 面板渲染（Shadow DOM）：胶囊、引导、进度、错误颜色/下一步、自动同步设置、吸附/收起                                             |
| 8    | [`src/copy.ts`](src/copy.ts)         | 主流程用户可见文案集中处：状态句、按钮、引导、错误原因/下一步表格（纯字符串，零依赖；抓取/协议层细节错误消息仍由对应模块返回） |
| 9    | [`src/gm.ts`](src/gm.ts)             | Tampermonkey 适配：GM 存储/HTTP 端口、token 分键存取、旧 token 兼容读取                                                        |

辅助文件：[`src/config.ts`](src/config.ts)（构建注入常量）、[`src/update.ts`](src/update.ts)（检查更新）、[`src/luoguLanguages.ts`](src/luoguLanguages.ts)（洛谷语言目录）。

## 授权流程（`src/auth.ts` + 授权页协作）

### 状态机

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> awaiting-claim-code: begin(platform)\n生成 PKCE + state，打开 /plugin/authorize
  awaiting-claim-code --> awaiting-claim-code: 收到 jufe-algo:plugin-pkce\n记录 pageVerifier
  awaiting-claim-code --> claiming: 收到 jufe-algo:plugin-claim\n或手工 submitClaimCode
  claiming --> exchanging: claimWithRetry 拿到一次性 plugin_code
  exchanging --> connected: exchangeToken 成功\ndevice token 写 GM
  awaiting-claim-code --> error: PKCE 生成失败
  claiming --> error: 领取码格式错/已被用/领取失败
  exchanging --> error: 422 risk_version / 401 code 无效 / 其他失败
  error --> awaiting-claim-code: 再点「连接 JUFE Algo」
  connected --> idle: forget（清除本机连接）
```

- 启动时只认「GM 里有没有 token」：**设备授权永久有效**（撤销/解绑前持续可用），旧版本写入的 token 即使 `expiresAt` 缺失、为空或已过期也继续算已连接，不按本地时间清 token。
- `token(platform)` 直接返回存储里的 token；初始快照有 token 即为 `connected`，文案不展示凭据有效期。
- 领取码 / plugin_code / verifier 只在内存 `pending` 与请求体里；`claimWithRetry` 只对网络、超时、429、5xx、`IDEMPOTENCY_IN_PROGRESS` 重试（约 1.5 秒一次），终态错误立即停。

### 时序图（PKCE / 领取码 / 授权页 / postMessage）

```mermaid
sequenceDiagram
  participant S as OJ 页面脚本(userscript)
  participant W as 授权页 /plugin/authorize
  participant API as JUFE Algo /api/plugin/*
  participant GM as GM 存储

  S->>W: window.open(?origin=OJ&platform=LUOGU|QOJ|ATCODER&client_version&scope)
  Note over S,W: 页面要求 window.opener；不依赖弹窗消息也能手工粘贴领取码兜底
  W->>API: 页面自己生成 PKCE 对，POST /api/plugin-authorizations(code_challenge)
  API-->>W: authorization_url + claim_code(2 分钟)
  W-->>S: postMessage jufe-algo:plugin-pkce {platform, code_verifier}
  W-->>S: postMessage jufe-algo:plugin-claim {platform, claim_code}
  Note over S: 校验 event.origin === apiOrigin 且平台匹配
  S->>API: POST /api/plugin/claims {claim_code}（1.5s 轮询重试可恢复错误）
  API-->>S: 一次性 plugin_code
  S->>API: POST /api/plugin/tokens {code, code_verifier, client_kind, client_version, risk_version}
  API-->>S: {token, scope, expires_at(兼容字段，不据此判失效)}
  S->>GM: setValue(token, apiOrigin + platform)
  Note over S: 进入 connected → 立即 startSync；后续同步凭 device token 调用 start
```

- 授权页消息校验：`event.origin` 必须精确等于脚本配置的 `apiOrigin`，平台不符/载荷不合法拒绝；`claim_code` 格式为 16..128 位 base64url 字符。
- `risk_version` 不一致（422）保持「需重新确认授权」：提示重新点「连接 JUFE Algo」并重新确认授权，不落 token。
- `POST /api/plugin/tokens` 的 `expires_at` 是已废弃兼容字段（字符串 / `null` / 缺失都可解析），新客户端不展示、不参与失效判断；响应带非空字符串时仍会随 token 写入 GM 的 `expiresAt` 字段，仅作兼容存储。

## 同步流程（`src/sync.ts` + `src/index.ts`）

### 状态机

```mermaid
stateDiagram-v2
  [*] --> idle
  idle --> starting: startSync 且本机有 token
  starting --> syncing: createSyncSession 201/200 且 ACTIVE
  syncing --> syncing: 逐页抓取/限速/上报
  syncing --> restarting: 回执 next_expected_page=1 且 page>1\n（restart 次数 +1）
  restarting --> syncing: reset 缓存，从第 1 页重扫
  syncing --> completed: completed=true → GET status
  completed --> starting: 再次同步 / 自动同步触发（2.5s 仅 UI 自动收起面板，状态仍为 completed）
  syncing --> paused: 用户暂停/取消（返回 continuation）
  paused --> syncing: 继续同步（同一会话从 expected_page 续传）
  syncing --> interrupted: 会话结束/401 会话失效\n重开一次后仍失败
  interrupted --> starting: 继续同步（已清 request_id，换新 id）
  starting --> error: 设备授权失效/撤销（清本机 token）
  syncing --> error: 真错误（原因 + 下一步）
  syncing --> cooldown: 429 RATE_LIMITED / SYNC_COOLDOWN / SYNC_IN_PROGRESS（带 retryAt）
  error --> starting: 重试 / 重新连接
```

### 时序图（start → pages → status）

```mermaid
sequenceDiagram
  participant S as index.ts + sync.ts
  participant OJ as OJ 页面(白名单域名)
  participant API as JUFE Algo /api/plugin/*

  S->>OJ: discoverOjAccount（当前页/首页，必要时读登录态）
  S->>OJ: remoteCount()（只读第 1 页估总页数，QOJ/AtCoder 可为 0=未知）
  S->>API: POST /api/plugin/sync-sessions\nX-Plugin-Token + {platform, request_id, per_page, remote_count, account?}
  API-->>S: 201 新建 / 200 重放；{session_id, session_token, expected_page, page_delay_seconds, limits, status}
  alt status 非 ACTIVE（DONE/TERMINATED，过期按 TERMINATED）
    S->>S: 抛 SYNC_SESSION_ENDED → 清 request_id 换新 id 重开一次
  else status 为 ACTIVE 或旧后端缺省
    loop 从 expected_page 起，1-based
      S->>OJ: prefetch / fetchPage(page)（与限速等待、上报重叠，在途 ≤2）
      S->>S: validateSlice + computePageDigest
      S->>API: POST /sync-sessions/{id}/pages\nX-Plugin-Session-Token + {page, records, digest, has_next}
      API-->>S: receipt {accepted, duplicated, completed, next_expected_page}
      alt next_expected_page=1 且 page>1
        S->>S: restarts+1；>3 终止（RESTART_EXCEEDED，不自动重试）；否则 reset 缓存从第 1 页重扫
      end
    end
    S->>API: GET /sync-sessions/{id}（读最终状态；失败时用回执兜底，不让成功变失败）
  end
```

关键规则：

- **会话语义**：新建 201 / 同 `request_id` 重放或断点恢复 200；`expected_page` 是续传起点（1-based）。终态或已过期会话重放只返回状态与空 `session_token`，不轮换、不续期。
- **自愈（最多一次）**：收到非 `ACTIVE` 状态抛 `SYNC_SESSION_ENDED`；`pages` / `status` 返回 401 `PLUGIN_SYNC_SESSION_INVALID`（或旧后端带 `session` 上下文的 401 `UNAUTHENTICATED`）同样视为会话失效。`index.ts` 清掉持久 `request_id` 与内存 continuation，用新 `request_id` 在同一轮自动重开一次。**只有这次重开后仍拿不到可用会话**（重放仍为 `DONE`/`TERMINATED`，或 pages/status 再次报会话 401）才进入中性 `interrupted`（保留 token、不报红、不提示重新授权），主按钮「继续同步」；`NO_SESSION` 等其它错误按 `error` 分类处理，`paused` 只表示用户暂停。
- **401 细分**：
  - `PLUGIN_AUTHORIZATION_INVALID`（或旧后端携带 device token 的 start 返回 `UNAUTHENTICATED`）→ 设备授权失效/撤销：清本机 token 与 `request_id`，面板回未连接并提示点「连接 JUFE Algo」重新连接。
  - `PLUGIN_SYNC_SESSION_INVALID`（或旧后端携带 session token 的 pages/status 返回 `UNAUTHENTICATED`）→ 只清 `request_id` 自动重开，不动 token。
  - `protocol.ts` 为每个请求标注 `credential: "device" | "session" | "none"`，`isAuthorizationInvalidError` / `isSessionInvalidError` 据此兼容旧后端。
- **restart ≤3**：`next_expected_page=1` 且本次 `page>1` 表示远端记录变化，从第 1 页重扫；`sessions.generation` 由服务端维护，客户端不发送也不维护 generation。超限（409 `SYNC_RESTART_EXCEEDED`，或收敛后的 409 含「页面变化/重启」detail）立即终止，不自动重试。
- **limits**：`limits.max_pages` / `max_records` 在 start 时对照本地计划页数；服务端 422 `SYNC_LIMIT_EXCEEDED` / 超过上限同样终止并给下一步。
- **并发会话**：同平台已有会话需 2 分钟无进展后才可被新 start 替换；否则 409（忙）并提示稍后再试，不自动狂点。
- **限速与并行**：两次上报请求起点间隔 ≥ `page_delay_seconds`（上限 60 秒防误配置）；等待期间预取下一页，在途最多 1 个抓取 + 1 个上报。
- **分页 digest**：`computePageDigest(records)` 输出小写 hex SHA-256，输入是 UTF-8 字符串：

```text
按 records 顺序，每条记录输出：
  external_submit_id + U+001F + problem_key + U+001F + verdict + U+001F + String(Date.parse(submitted_at))
记录之间用 U+001E 连接，最后不加分隔符。
```

可选字段（`problem_name` / `language` / `contest_id` / `solved`）不参与 digest。`submitPage` 不传 `digest` 时由本层计算；传了则只做格式校验（重扫/重放复用同一摘要）。

## 自动同步（`src/autosync.ts` + `index.ts`）

自动同步只发生在洛谷 / QOJ / AtCoder 页面开着（或关闭前）的时候——服务端不存 OJ 密码，也不代登录；关闭自动同步（`0`）或页面没开时只可手动同步。自动触发必须同时满足：已连接、开启自动同步、距上次成功 ≥ 所选间隔（最短 30 分钟）、距上次自动触发 ≥ 30 分钟、UTC 当日自动触发 < 24 次、当前没有同步在进行。所有自动入口走 `autoSyncNow` 同一道闸；手动同步按钮（立即同步 / 重试 / 再次同步 / 继续同步）不经过这些节流，永远可用。

| 触发点 / 条件                | 决策                                                                                                  | 行为                                                                                               |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 页面打开（首次 / 刷新）      | 未连接（无本机 token）→ 直接返回                                                                      | 不自动同步；面板显示三步引导，自动同步设置隐藏且禁用                                               |
| 页面打开                     | 已连接 + 自动同步开启 + 满足上述间隔/节流/日限 → `ok`                                                 | 记一次自动触发（UTC 当日计数 +1）并开始同步                                                        |
| 页面打开                     | 已连接但 `minutes=0` → `off`                                                                          | 不触发；面板显示已连接未同步，只可手动同步                                                         |
| 页面可见期间每 30 分钟复查   | `minutes=0` → `off`                                                                                   | 自动同步关闭，只有手动同步                                                                         |
| 定时复查 / 回到可见          | 正在同步 → `busy`                                                                                     | 不重入                                                                                             |
| 定时复查 / 回到可见          | 距上次成功 < 设定间隔（最短按 30 分钟）→ `not-due`                                                    | 不触发                                                                                             |
| 定时复查 / 回到可见          | 距上次自动触发 < 30 分钟 → `interval`                                                                 | 失败也不会连点                                                                                     |
| 定时复查 / 回到可见          | UTC 当日自动触发次数 ≥ 24 → `daily-limit`                                                             | 不触发；面板显示已暂停到明天，可手动同步                                                           |
| 页面隐藏 / `pagehide` 关闭前 | 走同一道闸（关表后补判一次）                                                                          | 最常见的漏同步时机；隐藏期间定时器停摆                                                             |
| `visibilitychange` 回到可见  | 立刻补判并恢复定时器                                                                                  | 走同一道闸                                                                                         |
| `pageshow`（bfcache 恢复）   | 只恢复定时器，不补判（补判由 `visibilitychange` 可见时触发）                                          | 不重复触发                                                                                         |
| 授权成功（`auth` connected） | 直接开始一次同步（不占自动节流计数）                                                                  | 授权完成后立即同步                                                                                 |
| 面板下拉                     | 可选 `0`(关闭) / `30 分钟` / `1 小时` / `2 小时` / `6 小时`，默认 30 分钟；旧「小时」存值自动换算迁移 | 改完立即生效并写 GM 键；面板说明写明按所选间隔检查、最短 30 分钟一次、每天最多 24 次，关闭后仅手动 |

## 错误分类表（`describeSyncError` 与 `copy.ts` 对齐）

错误态展示 = 颜色（`data-tone=error/warn/success`）+ 原因（`message`）+ 下一步（`nextStep`）；冷却态用倒计时。除页面抓取的瞬时错误（500/1000/2000ms 退避最多 3 次）与会话失效自动重开一次外，**同步接口错误不自动重试**。

| 用户看到的原因（`copy.errors`） | 典型来源 / 码                                                                    | 下一步                                                                                     | 自动重试   |
| ------------------------------- | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ---------- |
| 未登录或登录已失效              | `LOGIN_REQUIRED`（OJ 页面/接口 401/403、跳登录页）                               | 在当前页面登录后点「重试」                                                                 | 否         |
| 平台要求完成人机验证            | `CHALLENGE`（QOJ/AtCoder 挑战页）                                                | 先在平台页面手动完成验证，再点「重试」；插件不会自动重试                                   | 否         |
| 当前登录账号与授权账号不一致    | `ACCOUNT_MISMATCH`（OJ 页面账号不符）                                            | 换回已授权账号后点「重试」；或先点「清除本机连接」，到网页撤销授权后再点「连接 JUFE Algo」 | 否         |
| 该授权已记录另一个 OJ 账号      | 422 `UNPROCESSABLE`（账号冲突 detail）/ `accountConflict`                        | 先点「清除本机连接」，到网页撤销或解除该平台授权后再点「连接 JUFE Algo」                   | 否         |
| OJ 页面结构发生变化 / 解析异常  | `LAYOUT_CHANGED`、同步页校验失败 `SOURCE_INVALID`                                | 点「检查更新」升级脚本；仍失败稍后再试                                                     | 否         |
| 无法连接服务器 / 请求超时       | `PluginApiError` `network` / `timeout`；OJ `PAGE_UNAVAILABLE`                    | 检查网络后点「重试」                                                                       | 否         |
| 当前脚本版本过旧                | 426 `UPGRADE_REQUIRED`（`upgrade-required`）                                     | 点「检查更新」升级脚本后再试                                                               | 否         |
| 本机连接已失效（授权撤销/解绑） | 401 `PLUGIN_AUTHORIZATION_INVALID`，或旧后端 start 401 `UNAUTHENTICATED`         | 清本机 token；点「连接 JUFE Algo」重新连接                                                 | 否         |
| 同步会话已结束                  | 401 `PLUGIN_SYNC_SESSION_INVALID` / `SYNC_SESSION_ENDED`                         | 清 `request_id` 自动重开一次；仍失败进入中性中断，点「继续同步」                           | 仅重开一次 |
| 页面内容变化过于频繁 / 重启超限 | 409 `SYNC_RESTART_EXCEEDED`、本地 `RESTART_EXCEEDED`、409 detail「页面变化」     | 稍后再点「重试」；已同步数据不会丢失                                                       | 否         |
| 数据量超过单次上限              | 本地 `PAGE_LIMIT`、422 `SYNC_LIMIT_EXCEEDED` / detail「超过上限」                | 稍后再试或联系管理员                                                                       | 否         |
| 同步数据校验不一致 / 页顺序异常 | 422 `SYNC_DIGEST_MISMATCH` / `SYNC_PAGE_ORDER`                                   | 点「重试」；仍失败点「检查更新」                                                           | 否         |
| 操作过于频繁 / 冷却中           | 429 `RATE_LIMITED`（带 `Retry-After`）、409 `SYNC_COOLDOWN` / `SYNC_IN_PROGRESS` | 冷却倒计时期间主按钮为「稍后重试」且不可点；倒计时结束恢复「重试」                         | 否         |
| 已有同步正在进行 / 状态冲突     | 409 `SYNC_SESSION_BUSY` / `SYNC_STATE_CONFLICT`（阻塞 error，无 `retryAt`）      | 稍等片刻后点「重试」                                                                       | 否         |
| 服务器暂时不可用 / 响应格式异常 | 5xx、`protocol`、`invalid-input`                                                 | 稍后点「重试」或点「检查更新」                                                             | 否         |

授权阶段的 422 `risk_version` 不一致归「需重新确认授权」，由 `auth.ts` 映射为「授权规则已更新，请重新点『连接 JUFE Algo』并重新确认授权」，不落 token。

## TTL 与兼容字段术语表

| 术语                                       | 有效期 / 口径                                                     | 存在哪里 / 谁能看见                                                                                                                         |
| ------------------------------------------ | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| 领取码 `claim_code` / `plugin_code`        | 2 分钟，一次性                                                    | 授权页显示 + postMessage / 手工粘贴；只在内存与请求体，不落存储、不打印                                                                     |
| device token（`X-Plugin-Token`）           | **永久有效，直到在网页撤销授权或解绑平台**                        | 只存 GM 存储（`apiOrigin + platform` 分键）；不写 localStorage / Cookie                                                                     |
| 同步会话 token（`X-Plugin-Session-Token`） | 30 分钟 TTL（与设备授权无关）                                     | 只在内存 continuation；重启页面或完成后不保留                                                                                               |
| `request_id`                               | 无固定 TTL，完成同步或会话失效/清除连接时清掉；同 id 重放恢复会话 | GM 存储（按 `apiOrigin + platform` 分键）                                                                                                   |
| `expires_at`（token 响应）                 | 已废弃的兼容字段；不参与任何有效性判断                            | 若响应带非空字符串（如远未来 `9999-12-31`）会随 token 写入 GM 的 `expiresAt` 字段（仅存储兼容，不参与判断）；`null` / 缺失 / 空串不写该字段 |
| `risk_version`                             | 协议常量 `2026-12-04-v1`，不随版本改动                            | 脚本 `PLUGIN_RISK_VERSION` 与授权页 / 后端一致；不一致 422 需重新确认                                                                       |
| 自动同步节流状态                           | 同一平台自动触发 ≥30 分钟一次；UTC 自然日 ≤24 次；手动同步不受限  | GM 存储（`jufe-algo.auto-sync-throttle.*`）                                                                                                 |
| 上次成功时间 / 面板位置                    | 无 TTL                                                            | GM 存储                                                                                                                                     |

## 权限与隐私红线

- **只读白名单 OJ 域名**：`https://www.luogu.com.cn`、`https://luogu.com.cn`、`https://qoj.ac`、`https://atcoder.jp`；所有请求地址由固定模板 + 已校验账号 / 页码构造，不跟随用户输入访问任意地址。
- **只读提交元数据**：提交号、题号 / 题名、判题结果、语言、提交时间；不读取、不解析、不上传代码内容或题解。
- **`/api/plugin/*` 不读 Cookie**：一律 `credentials: "omit"`，GM 适配层 `anonymous: true`；不写 `document.cookie`，不写 localStorage；OJ 页面抓取才由浏览器对白名单域名自带登录态（`credentials: "include"` 或 GM 非匿名请求）。
- **文案边界**：面板与主流程的用户可见文案集中在 `copy.ts`（按钮名与当前状态主按钮一致）；抓取层（`ojpages/`）与协议层（`protocol.ts`）返回的底层细节错误消息由对应模块提供，`describeSyncError` 归类后的原因与下一步以 `copy.ts` 为准。
- **token 只进 GM 存储**：device token 按 `apiOrigin + platform` 分键保存；会话 token 只在内存；「清除本机连接」覆盖当前平台，彻底撤销到网页「管理授权」。
- **不打日志**：claim_code / plugin_code / device token / PKCE verifier / session token 明文不落 console、不进错误消息、不进 URL（verifier 只在内存 pending）。
- **API 基址不写死在源码**：默认值由构建期从 `package.json` 注入；运行时可被 GM 键 `jufe-algo.api-origin` 覆盖；源码里没有 IP 字面量。
- **风控 / 登录失效绝不自动重试**：识别到人机验证、登录页、账号不符时停下并提示在浏览器里手动处理；不绕过任何验证。
- **产物形态**：单文件 IIFE、无第三方依赖、面板在 Shadow DOM 内；不残留 ESM `import/export`、`localStorage` 读写或 `document.cookie =`。

## 改动指引

| 想改什么                        | 改哪里                                                                                                                                                                                                                                                 |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 改按钮 / 状态 / 引导 / 错误文案 | 先改 [`src/copy.ts`](src/copy.ts)（面板与主流程文案集中处；抓取/协议层细节错误消息在对应模块）；面板结构在 [`src/ui.ts`](src/ui.ts)，同步状态句在 [`src/sync.ts`](src/sync.ts)；同步更新 `tests/pluginSyncUi.test.ts` / `pluginSyncUserscript.test.ts` |
| 改错误分类 / 新增错误下一步     | 在 [`src/sync.ts`](src/sync.ts) `describeSyncError` 归类，在 `copy.ts` 的 `errors` 表加原因 + 下一步；`PluginApiError` 码与凭证上下文在 [`src/protocol.ts`](src/protocol.ts)；补文案表对齐测试                                                         |
| 新增一个 OJ 平台                | 先改共享协议 `packages/oj-protocol/src`（平台键、站点 origins、配额）；再改 `protocol.ts` 的每页上限、`ojpages/` 的解析与数据源、`index.ts` 的 origins、`gm.ts` 清理列表、`auth.ts` 平台校验、`build.mjs` 的 `@match` / `@connect` 与 README / 测试    |
| 改协议 / 端点 / Header / 错误码 | 先改后端 OpenAPI 契约与生成类型，再改 [`src/protocol.ts`](src/protocol.ts)（路径、解析、错误映射、`credential` 标注）与 `scripts/simulate.mjs` 的 fake server；`build.mjs` 断言同步加关键常量                                                          |
| 改自动同步节奏 / 节流           | 决策纯函数在 [`src/autosync.ts`](src/autosync.ts)，运行时闸门与存储键在 [`src/index.ts`](src/index.ts)；面板说明在 `copy.ts` + `ui.ts`                                                                                                                 |
| 改面板布局 / 交互               | [`src/ui.ts`](src/ui.ts)（Shadow DOM 样式与 DOM）；`tests/pluginSyncUi.test.ts` 只锁行为与可观察文案，不锁像素                                                                                                                                         |
| 改授权页协作                    | 授权页契约在 `src/features/oj` 与 `src/shared/oj/pluginBridge.ts`（白名单 targetOrigin）；脚本侧在 [`src/auth.ts`](src/auth.ts)，消息常量来自 `packages/oj-protocol`                                                                                   |
| 发布新版本                      | 只改 [`package.json`](package.json) 的 `version` 并同步 `src/shared/utils/userscript.ts` 的展示常量；跑 `node packages/userscript/build.mjs --release` 覆盖 `public/userscript/` 产物；`--check` 会校验产物与源码逐字节一致                            |

## 目录

| 文件 / 目录             | 作用                                                                                                                                |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `src/index.ts`          | 入口装配与触发：平台识别、GM/协议/授权/面板/自动同步接线、会话自愈、401 授权失效清 token、清除本机连接                              |
| `src/auth.ts`           | 授权状态机：PKCE、打开 `/plugin/authorize`、postMessage 校验、claim 轮询、token 落 GM、平台 `LUOGU`/`QOJ`/`ATCODER`                 |
| `src/sync.ts`           | 同步状态机：start → page → status、断点续传、restart ≤3、限速/预取、暂停/取消、`describeSyncError` 错误分类                         |
| `src/protocol.ts`       | 纯 HTTP 客户端：claim / token / sync-sessions / pages / status、错误映射、`PluginApiError`、`credential` 标注、401 分类辅助、digest |
| `src/copy.ts`           | 主流程用户可见文案集中处：面板/按钮/引导/状态/错误原因与下一步/自动同步说明（抓取/协议层细节错误消息由对应模块返回）                |
| `src/gm.ts`             | Tampermonkey 适配：GM 存储（缺失降级内存）、device token 分键与旧 token 兼容、`GM_xmlhttpRequest → fetch`                           |
| `src/ojpages.ts`        | 页面抓取入口（实现拆在 `src/ojpages/`）：当前账号识别、洛谷/QOJ/AtCoder 解析与分页数据源、单页退避重试                              |
| `src/luoguLanguages.ts` | 洛谷语言数字 ID → 官方展示名（唯一维护点；未知 ID 回落 `Others`）                                                                   |
| `src/autosync.ts`       | 自动同步：间隔档位、旧存值归一、节流状态、页面生命周期调度                                                                          |
| `src/ui.ts`             | 进度面板（Shadow DOM）：胶囊、三步引导/信任说明、进度/错误颜色与下一步、自动同步设置、上次成功、清除本机连接、吸附/自动收起         |
| `src/update.ts`         | 「检查更新」：解析 meta.js `@version` 并做 semver 比较                                                                              |
| `src/config.ts`         | 构建期注入的 `DEFAULT_API_ORIGIN` / `USERSCRIPT_VERSION`                                                                            |
| `scripts/simulate.mjs`  | 模拟全链路（不进生产打包）：fake plugin server + 洛谷/QOJ 夹具；覆盖授权、同步、重试、过期会话、自动同步与节流                      |
| `scripts/sim-entry.ts`  | 模拟脚本打包入口（只 re-export 真实模块）                                                                                           |
| `tests/`                | Vitest 单测（见下方测试地图），由根 `npm run test` 执行                                                                             |
| `build.mjs`             | esbuild 构建：banner（含三平台 `@match` / `@connect`）+ 单文件 IIFE + 产物断言 + 版本闸门                                           |
| `package.json`          | `version` 与 `userscript.apiOrigin` 是**单一配置源**                                                                                |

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

`public/userscript/jufe-algo-sync.user.js` 是已发布产物（当前 0.5.0），由源码 `--release` 生成；默认构建留在 `packages/userscript/dist/`（该目录被根 `dist` 规则忽略）。`--release` 有两道闸：现有 public 产物必须仍是 IIFE + 带 `@version`；`package.json` 的 version 必须严格大于现有 public 产物 `@version`。

### 构建断言（`--check` 与真实构建都会跑）

- 产物以 `// ==UserScript==` 开头，含 `@version <package.json version>`
- 是 IIFE，没有 ESM `import/export` 残留
- 含 `/api/plugin/claims`、`/api/plugin/tokens`、`/api/plugin/sync-sessions`、`X-Plugin-Protocol-Version`
- 含 `X-Plugin-Token`、`X-Plugin-Session-Token`
- 含授权页消息类型 `jufe-algo:plugin-pkce` / `jufe-algo:plugin-claim`
- 含新 401 错误码 `PLUGIN_AUTHORIZATION_INVALID` / `PLUGIN_SYNC_SESSION_INVALID`
- 含注入的 API 基址；覆盖 `https://atcoder.jp/*` 与 `// @connect      atcoder.jp`
- 不含旧凭据有效期文案（`90 天` / `凭据有效至` / `忘记授权`）
- 没有 `localStorage` 读写、没有 `document.cookie =` 写入、没有 `console.*` 日志
- 若 `public/userscript/` 已有产物且版本与 `package.json` 相同，`--check` 还要求 `.user.js` / `.meta.js` 与当前源码构建逐字节一致（改了脚本源码需 bump 版本并 `--release` 重新发布）

## 协议层（`src/protocol.ts`）

契约源：后端 `api/openapi/public.yaml` 的 `/api/plugin/*`、前端生成类型 `src/api/gen/types.ts` 的 `Plugin*` 段。

| 方法                | HTTP                                        | Header                              | 备注                                                                                                         |
| ------------------- | ------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `claim`             | `POST /api/plugin/claims`                   | 协议版本                            | body `{claim_code}`；200 一次性 `plugin_code`（2 分钟内有效）                                                |
| `exchangeToken`     | `POST /api/plugin/tokens`                   | 协议版本                            | body `{code, code_verifier, client_kind, client_version, risk_version?}`；200 device token（永久有效至撤销） |
| `createSyncSession` | `POST /api/plugin/sync-sessions`            | 协议版本 + `X-Plugin-Token`         | body 可选 `account`；201 新建 / 200 重放或恢复；返回 `status`、`session_token`（终态为空串）与 `Location`    |
| `submitPage`        | `POST /api/plugin/sync-sessions/{id}/pages` | 协议版本 + `X-Plugin-Session-Token` | 重复页 `duplicated=true`；`digest` 不传时由本层计算                                                          |
| `getSyncSession`    | `GET /api/plugin/sync-sessions/{id}`        | 协议版本 + `X-Plugin-Session-Token` | 完成后可幂等读取                                                                                             |

### 错误映射与 401 分类

失败统一抛 `PluginApiError`：`message` 是可直接展示的中文（优先服务端 `problem.detail`，无 detail 按状态码给中文兜底）；`kind` / `status` / `code` / `detail` / `traceId` / `retryAfterSeconds` 保留给 UI 与状态机分支；`credential` 标出该请求携带的是 `device`、`session` 还是 `none`。

- 401 `PLUGIN_AUTHORIZATION_INVALID` → 设备授权失效/撤销；401 `PLUGIN_SYNC_SESSION_INVALID` → 同步会话过期/终止。
- 旧后端只有 401 `UNAUTHENTICATED`：`credential=device` 按授权失效处理，`credential=session` 按会话失效处理，`credential=none`（claim/token 端点）由授权状态机按「授权码无效或已使用」提示重新连接。
- **409 + `SYNC_RESTART_EXCEEDED`**：固定终止提示，必须终止同步、**不自动重试**；若后端把域内码收敛成 409 `FAILED_PRECONDITION`，`describeSyncError` 按 detail 关键词归为同一类。
- 422 `risk_version` 不一致：授权阶段映射为「授权规则已更新，请重新确认授权」，不落 token；同步阶段按 `describeSyncError` 的 `riskVersion` 文案提示重新确认授权。
- 429 带 `Retry-After` 秒数；与 409 `SYNC_COOLDOWN` / `SYNC_IN_PROGRESS` 一样，`describeSyncError` 把它们转成带 `retryAt` 的冷却态：倒计时期间主按钮是「稍后重试」且不可点，倒计时结束后恢复为可点的「重试」。
- 409 `SYNC_SESSION_BUSY` / `SYNC_STATE_CONFLICT` 是阻塞 error（不设 `retryAt`、没有冷却倒计时），提示稍等片刻后点「重试」。

## 页面解析与平台差异（`src/ojpages.ts` 与 `src/ojpages/`）

- **洛谷**：读取记录列表页 `_feInjection`（按登录 UID 与页码）；当前账号依次取当前页 HTML、`_uid` Cookie、再兜底请求首页。登录 UID 必须是正整数；别人或未登录页直接拒绝。语言名只由 `src/luoguLanguages.ts` 的目录映射为官方展示名（未知 ID 回落 `Others`）。
- **QOJ**：按语义锚点解析新旧模板，不依赖固定列号——提交号取 `/submission/{id}` 或首格，题号取 `/problem/{id}`，提交者取 `/user/profile/{encoded}` 或 `.uoj-username`（HTML 解码 + URL 解码，trim 后先精确、再忽略大小写比较）；判题优先 `uoj-score`（≥100 记 AC，其它分数 / 部分分记 `UNKNOWN`），否则看判题文本；语言按表头映射或已知语言语义识别，时间优先 `<time datetime>`，否则按 UTC+8 文本解析并转 UTC。`tbody` 可缺省；首页空表或单格 `colspan` 的 `None` / 无 / 空行返回空页（`hasNext=false`），其它页视为版面变化。请求 URL 与最终 URL 都校验 origin 为 `https://qoj.ac`、路径 `/submissions`、`page` 与 `submitter` 匹配；跨站、错页、登录、挑战页、账号不符分别抛明确错误。
- **AtCoder**：只请求 `https://atcoder.jp`。当前账号优先从当前页导航 / 菜单的 `/users/<name>` 识别，否则请求官方首页识别；登录页 / 挑战页给出明确错误。同步数据来源是官方用户历史页 `/users/{account}/history`：按出现顺序去重提取 `/contests/<contest>`（跳过 `archive`），逐场读取 `/contests/<contest>/submissions?f.User={account}`（多页时带 `page`）。表头 / 行内语义解析：题号取 `/contests/{contest}/tasks/{task}`，提交者取 `/users/{name}` 并校验等于授权账号，判题按 `label-success` 等类名 / 状态文本，语言保留原文，时间按 JST（`YYYY-MM-DD HH:mm:ss+0900` 或 `<time datetime>`）转 UTC；行内有 `/submissions/{id}` 用数字提交号，否则由 `contest + task + 提交时间 + 页内同元组序号` 生成稳定 id（超过 64 字符取短哈希）。多个 contest 的行拼成顺序数据流，按每页上限（100 条）切成逻辑页上报；空页视为该场结束，`remote_count` 报 0（未知）由 `has_next` 收尾；URL 校验 origin、路径、`page` 与 `f.User`。
- **抓取节流与重试**：下一页在上一页上报 / 限速等待期间预取，任意时刻在途 ≤2（1 个抓取 + 1 个串行上报）；单页瞬时错误按 500 / 1000 / 2000ms 退避重试最多 3 次；人机验证、登录失效、账号不符、解析失败不重试。
- **验证边界**：QOJ 新旧模板与 AtCoder 历史 / 提交页解析目前由夹具单测覆盖（`tests/pluginSyncOjPage.test.ts`、`tests/pluginSyncAtCoderPage.test.ts`），尚无真实登录页面的 DOM 实测；QOJ 新模板来自公开第三方夹具，部分分 / 非 100 分的判题按 `UNKNOWN` 保守处理。

## 同步语义补充（`src/sync.ts`）

1. `POST sync-sessions` 新建 = 201、同 `request_id` 重放 / 断点恢复 = 200；`expected_page` 是续传起点。终态 / 过期重放只返回状态与空 token，由 `index.ts` 清旧 `request_id` 并换新 id 重开（最多一次）。
2. 分页 **1-based**；每页之后看 `receipt.next_expected_page` 继续，`completed=true` 即结束。
3. `next_expected_page === 1` 且本次 `page > 1` → 服务端判定页面内容变化，**从第 1 页重扫**（客户端最多 3 次，`PLUGIN_MAX_SYNC_RESTARTS`）；`sessions.generation` 是绑定代次，restart 由 `pages.restart` 承载，客户端不发送 / 不维护 generation。
4. 收到 409 + `SYNC_RESTART_EXCEEDED` → 立即终止并提示稍后再试。
5. 同一平台已有会话时，新 start 要等旧会话 **2 分钟无进展**才可替换，否则返回 **409**（忙），不自动狂点。
6. 会话 30 分钟 TTL；中断后重新点「继续同步」从服务端 `expected_page` 继续（`request_id` 持久化到 GM）。
7. 页间按 `page_delay_seconds` 限速：两次上报的请求起点间隔 ≥ 该值；等待期间预取下一页，抓取与等待 / 上报重叠（在途 ≤2）；暂停 / 取消在每页开始前检查。
8. `remote_count`：洛谷读页面自带的总数；QOJ 没有总数，多页时声明 0（未知）；AtCoder 多场汇总没有单一总数，声明 0（未知），由逐页 `has_next` 收尾。估小会被服务端按 `remote_count` 提前判完成而截断数据。
9. 同步开始时把 `discoverOjAccount` 识别到的当前登录账号作为可选 `account` 上报（洛谷数字 UID；QOJ / AtCoder 用户名），缺省或空串不发送。授权尚未记录时后端首次写入；同一账号重复上报幂等（QOJ / AtCoder 忽略大小写）；已记录不同账号返回 422，需先撤销或解除该平台授权后重新连接；格式非法返回 400。记录的账号只在授权生效期间作为公开 OJ 账号出现在用户主页。旧版插件不发送该字段仍可同步，只是主页不显示插件平台账号。

## 测试地图

根 `npm run test` 的 Vitest 覆盖（本包测试位于 `packages/userscript/tests/`，由 `vitest.config.ts` 与 `tsconfig.userscript-tests.json` 纳入）：

| 测试文件                        | 覆盖内容                                                                                                                                                                                                                                                        |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pluginSyncOjPage.test.ts`      | 洛谷解析与语言目录、QOJ 新旧模板语义解析、空页、解码用户名、`uoj-score` 与文本判题、时间、URL 校验、发现账号、退避重试与不重试边界                                                                                                                              |
| `pluginSyncAtCoderPage.test.ts` | 当前用户与历史页、提交页表头 / 无表头语义、判题 / 语言 / 时间、无数字提交号稳定 id、URL 校验、多 contest 逻辑分页、空页、prefetch / reset、重试边界、断点恢复                                                                                                   |
| `autoSyncOptions.test.ts`       | 间隔档位与旧存值归一、到期判定、客户端节流、页面生命周期、面板自动同步文案                                                                                                                                                                                      |
| `autoSyncRuntime.test.ts`       | 运行时接线：未连接不自动同步、旧 token 过期/缺失仍已连接、当日 24 次上限提示、未到间隔不发请求                                                                                                                                                                  |
| `syncPacing.test.ts`            | 页序与限速、在途上限、重扫 / restart                                                                                                                                                                                                                            |
| `syncAccount.test.ts`           | 同步开始上报 `account` 的请求体、缺省与格式边界                                                                                                                                                                                                                 |
| `syncSessionSelfHeal.test.ts`   | 终态重放自愈最多一次、`PLUGIN_SYNC_SESSION_INVALID` / 旧后端会话 401 自动重开、`PLUGIN_AUTHORIZATION_INVALID` / 旧后端 start 401 清 token、两次失败中性 interrupted、ACTIVE 重放续传、旧后端无 status 兼容、协议解析、旧 token 兼容                             |
| `pluginSyncUi.test.ts`          | 主按钮状态机与文案（含冷却结束后恢复「重试」）、首次三步引导/信任说明/隐藏禁用自动同步、已连接未同步、同步中进度与保持打开提示、完成自动收起且按钮为「再次同步」、中断中性态、错误颜色+原因+下一步、授权失效重新连接、清除本机连接旁注、检查更新、上次同步/吸附 |
| `pluginSyncUserscript.test.ts`  | digest、协议错误映射与 token `expires_at` 兼容、401 新码/旧码按凭证分类、授权页消息与 claim 轮询、完整授权与旧 token 兼容、risk_version 422、同步状态机与 `describeSyncError` 文案表对齐                                                                        |

包外相关测试：`src/shared/oj/__tests__/catalog.test.ts`（共享协议与前端目录 / 脚本配额一致）、`pluginBridge.test.ts`（授权页 opener 白名单）、`src/shared/utils/__tests__/userscriptVersion.test.ts`（产物版本同源、IIFE / 协议常量 / 凭据边界）、`userscriptSource.test.ts`（安装产物读取）。

- `node packages/userscript/build.mjs --check` 验证 banner、IIFE、关键端点 / 头 / 消息类型、新 401 码、注入基址、AtCoder `@match` / `@connect`、旧有效期文案缺席与无 localStorage / Cookie 写入；public 版本与源码相同时逐字节比对已发布产物。
- `node packages/userscript/scripts/simulate.mjs` 用 fake plugin server + 洛谷 / QOJ 页面夹具跑全链路（授权、分页、重放、重扫、过期会话重放后换新 `request_id` 成功、错误分支、自动同步、节流与预取）。
- **未声称已验证**：真实浏览器在洛谷 / QOJ / AtCoder 登录态下的端到端点击验收、真实 QOJ 新模板与 AtCoder 登录页 DOM 实测均未在本仓自动化中跑通；夹具通过不等于线上页面结构与选择器已实测。
