# JUFE Algo Frontend — AGENTS.md

本仓唯一权威说明。路由以 `src/app/router/index.ts` 为准，菜单以 `src/app/nav.ts` 为准。

## 1. 技术栈

| 层          | 选型                                                                                         |
| ----------- | -------------------------------------------------------------------------------------------- |
| 框架        | Vue 3 `<script setup lang="ts">` + TypeScript 5.9                                            |
| 构建        | Vite 8（rolldown）+ `vue-tsc`；Node 22.12+（`.nvmrc` = 22.23.5，npm 10.9.9）                 |
| 状态        | Pinia + `vue-router`；服务端状态用 `use<X>.ts` + `ref/computed` + 显式轮询，**无 vue-query** |
| HTTP        | `openapi-fetch` + 生成类型 `src/api/gen/types.ts`                                            |
| 图表 / 内容 | ECharts + vue-echarts；`marked` + `DOMPurify`                                                |
| 样式        | 纯 CSS 变量；三主题（light / dark / jufe）                                                   |
| 脚本        | `packages/userscript/` 独立 package，esbuild 出 IIFE                                         |
| 明确没有    | Axios、crypto-js、UI 组件库、Tailwind、CSS 预处理器                                          |

## 2. 目录

```text
src/
├── app/          router/index.ts、nav.ts、routePrefetch.ts、routePageCache.ts、layout/、ErrorBoundary.vue
├── pages/        路由级页面，按目录懒加载（68 条路由：47 条页面路由 + 21 条 redirect；46 个页面组件）
├── features/     16 个域：auth users home team oj stats rank contest task culture content exports admin-*（admin-classes / admin-ops / admin-roster / admin-users）
├── shared/       api/ stores/ ui/ utils/
├── api/gen/      生成物，禁止手改
├── assets/css/   theme.css（唯一调色板）、design-system.css（公共类 / 断点）、rank-self.css（排行榜本人置顶与高亮）、motion-stability.css（全局动效兜底）；table.css、navagation.css 为遗留文件，不再引入
└── test/         Vitest setup + MSW
packages/userscript/  洛谷 / QOJ / AtCoder 油猴脚本
e2e/                  Playwright：真栈链路 + visual/
```

`admin` 现拆成 `features/admin-*`，`org` 落在 `users` / `admin-classes`，导出目录是 `exports`；新增代码不再扩大拆分。

## 3. 硬规则

### 3.1 数据层

- 页面只 import feature 的 `index.ts`；不直接 `fetch` / `openapi-fetch`，不 import 生成类型。
- 请求集中在 `features/<domain>/api.ts`：生成类型 → 领域模型（RFC3339 → Date、problem、cursor）。
- **features 之间禁止横向 import**（ESLint 拦）；跨域组合在 `pages/` 编排。
- 生成物禁改：`src/api/gen/types.ts` 只能 `npm run gen:api` 重生成。
- 错误统一 problem+json：401 由 client 清 store 跳 `/login?redirect=`；403 用 `NoPermission` / 错误态；4xx/5xx 用错误态或 Toast。
- 会话是 HttpOnly Cookie（`jufe_sid`），不落浏览器存储；写请求带 CSRF。
- 洛谷语言名只在 `packages/userscript/src/luoguLanguages.ts` 维护，其它层不硬编码语言枚举；增删语言只改目录并重建发布产物。
- 周期报告只消费后端 `sections`：数字、百分比、上期 / 变化、点评与空态描述都来自响应，前端只格式化与渲染，不重算、不重排。
- OJ 绑定与同步总览（`/me/oj`）只消费 `GET /api/oj/sync-overview`（`useOjSyncOverview`）：平台顺序、渠道、有效绑定/授权状态、同步摘要、提交数与可用动作全部来自响应；前端不按平台/渠道拼行、不重算授权过期，也没有第二张授权表或按账号的 sync-state 轮询。解绑统一走按平台命令 `DELETE /api/oj/bindings/{platform}`；`/me/oj` 授权弹层与 `/plugin/authorize` 共用 `PluginAuthorizationDetails`、`REVOKE_AUTH_CONFIRM` 与同一份 `effective_status` 展示口径。

### 3.2 路由与权限

- 路由全部懒加载；菜单与路由同源 `nav.ts`，页面不写死导航。
- 公开页只有 `/login`、`/register`，其余先 `auth.ensureInitialized()`，未登录跳登录。
- `meta.requiresRole: "staff" | "admin"`，不满足跳 `/403`。
- 后台路由 `/dashboard/*`；旧 `/admin/*` 只留永久 redirect。
- 内容管理「周报与月报」`/content/reports`（`ContentReportsPage`，`requiresRole: "staff"`：管理员 / 助教 / 教师；学生跳 `/403`）：侧栏「内容管理」组入口，后台管理组不再列；旧 `/dashboard/reports` 永久 redirect 到新路径并只保留 `period` / `anchor`（其余 query 丢弃）；后台首页「本周周报」「本月月报」仍直达新路径并自动生成。URL `?period=WEEK|MONTH&anchor=YYYY-MM-DD` 是唯一状态，周 / 月切换、上一期 / 下一期 / 回到本期 / 日期定位用 `router.replace` 写回 query。报告按 `section.kind`（`METRICS` / `BARS` / `SERIES` / `TABLE`）与 `status=EMPTY` 通用渲染，不按 section key 写分支、不二次计算；每段唯一展示文案是必填非空的 `comment`（OK 数据后一行，EMPTY 紧凑空态的 description 只渲染一次），deprecated 的 `note`（恒 `null`）/ `notes`（恒 `[]`）不读取、不展示。屏幕不显示时区、报告生成时间、全局口径说明或方法小字，必要含义折进汇总行、标签与列头。表格超过 20 行在屏幕上折叠为 20 行并可展开全部（全量行常驻 DOM）；SERIES 每日数据表常驻 DOM，按钮只切换屏幕折叠。已有报告时刷新、切期保留旧内容并标 `aria-busy`；失败不保留旧报告；请求序号丢弃旧响应。报告只展示学生训练相关段落，不包含导出作业、操作日志分布与上游数据源新鲜度（相关后台功能仍保留）；行政班表现与选课班表现两节各自成节且表格只列班级、活跃率、去重 AC 题次；周报 30 段、月报 31 段。
- 报告「导出 PDF」走浏览器原生打印另存为，不新增接口、作业或依赖：已有报告且非加载 / 更新中才可点；点击时以导出名临时设置 `document.title`，`afterprint` / 卸载恢复，Ctrl+P 同样生效。打印样式只在全局 `src/assets/css/report-print.css`（`main.ts` 最后引入），须保持 A4 纵向、三主题白底、隐藏导航与控件、打印标题区、全 30 / 31 段、全量表格行与 SERIES 每日表、页眉页码。
- 排行榜 `/rank` 登录可见，同页两个页签：排行榜（默认）与班级总览（`?tab=classes`，可带 `class=<id>`）；班级总览对所有登录用户公开只读，导出仍仅 staff。旧 `/coach/overview` redirect 到 `/rank?tab=classes`，导航不单列「全组状态」。
- 用户主页 `/users/:id`（`UserProfilePage`）登录可见，不要求 staff：身份头 `UserProfileHeaderCard`（56px 头像、姓名、`@username`、角色/状态、行政班与选课班、加入时间；学号仅本人或 staff）→ `ProfileOjAccounts` 与刷题总览并排 → 热力图 → 班级统计 → 团队。本人且非教师可从 OJ 卡去 `/me/oj`。
- 后台「用户与名单」`/dashboard/users-roster`（`AdminUsersRoster`，仅 admin）含三个页签：`?tab=users`（默认）、`?tab=import`、`?tab=students`；旧 `/dashboard/users`、`/dashboard/roster*`、`/admin/users`、`/admin/roster*` redirect 到对应页签并保留合法 `status` 与 `tab=students`。侧栏后台管理只留「用户与名单」一个入口。
- 前端守卫只管显示与路由，数据权限以后端 403/404 为准。
- 角色判断用 `shared/utils/role.ts` 与 auth store，**禁止手写角色数字**。

### 3.3 UI

- 按钮只用 `AppButton`（variant：default / primary / danger / ghost；size：sm / md / lg / icon）；危险操作用 `ghost` + `.text-danger`。
- 颜色只走 `theme.css` 变量；字体继承 `--font` / `--mono`；字号只用 `--fs-*` + `--lh-*`（最小 12px，禁止 10/11px）。
- 间距只用 4 / 8 / 12 / 16 / 20 / 24 / 32（`--sp-*`）；断点只用 1200 / 1024 / 860 / 640 / 480；隐列用 `.hide-*`。
- 页面容器用 `.page`（1200）/ `.page-mid`（1040）/ `.page-narrow`（720）居中；认证页用 `--w-auth` / `--w-auth-wide`。
- 卡片 14px 圆角 + 1px 边框 + 无重阴影；卡头最小高 48px；不写死 `height`；宽内容在卡内滚动。
- 表格用 `AppTable`：列配置 `primary` 标主列、`hide` 折叠次列；长文本单行省略 + `title`；数值列不省略。已有行时 `loading` 保留旧行并在表格容器标 `aria-busy="true"`，仅无行时显示 `LoadingState`；错误态在 `loading` 结束后优先于行/空态展示。
- 五态用 `states/`：`EmptyState` `LoadingState` `ErrorState` `NoPermission` `LongText`。
- 加载态延迟揭示：`LoadingState` 挂载后 300ms 内保持不可见但占位（`useDelayedLoading`，阈值 `LOADING_REVEAL_DELAY_MS`），未揭示时只做透明占位并暂停转圈 / 骨架动画，揭示后才运行；超过阈值才显示，阈值内完成的请求不出现加载提示。
- 已有数据时刷新、换筛选或翻页不得把内容整块替换成骨架/加载态，保留旧内容到新数据返回。
- 首页统计卡（`DashboardStatCard` / `useStatCardSwitch`）：六卡固定顺序（生涯 AC、累计通过题、今日、本年、本月、本周），默认显示 AC。鼠标悬停 80ms 后显示提交、离开 120ms 后恢复，快速进出取消旧定时器；键盘聚焦立即切换，Enter / Space 或触屏轻点固定提交（再次触发回 AC），Escape 或点卡外恢复；数据刷新不重置当前显示态。切换只影响当前卡，标签、数值、上期对比与可访问名称整组替换；「累计通过题」不切换、不进 Tab 顺序。可切换卡为带 `aria-pressed` 的按钮语义并常驻「提交」弱提示；只有 AC 数据（旧后端无 `submits`）时按 AC-only 展示，不显示提交提示、不可切换。数值缺失显示「—」不当 0，上期为 0 显示「— 较上期 0 次」。空态 `allZero` 同时看 AC 与提交：AC 与提交（有给出时）全为 0 才是空号，只有 WA 提交的账号照常展示；旧后端沿用 AC 空态口径。
- 平台中文名/品牌色/目录顺序/插件站点统一 `shared/oj/catalog.ts`（协议键与站点边界来自 `packages/oj-protocol`），`shared/utils/platform.ts` 只转出；OJ 色点用 `--oj-*`。
- `/me/oj` 六平台同一 `OjSyncPlatformRow` 骨架（标题、渠道与绑定状态胶囊、账号/授权摘要、同步摘要、失败与换绑提示、限制说明、操作）；操作严格按总览 `actions` 的顺序渲染，不按平台分支补按钮。纯插件未绑定只给插件绑定引导，过期/撤销/仅历史账号如实标不可用；同步状态/失败/确认文案只在 `features/oj/{statusText,failureText,confirmText,syncOverviewView}.ts` 维护。
- 用户主页 OJ 账号只消费 `UserDetail.oj_accounts`（服务端绑定 + 生效插件授权记录的 `account`，六平台）：`ProfileOjAccounts` 空账号也保留卡与空态（不解释原因），外链只走 `features/users/ojLinks.ts` 的固定平台 https 模板 + `encodeURIComponent(username)`，`target="_blank"` + `rel="noopener noreferrer"`；未知平台、空白或控制字符、超长或不符平台格式的 handle 不渲染；不展示同步/授权状态或绑定版本。
- 人员头像与主页入口统一 `shared/ui/UserAvatar.vue` + `UserLink.vue`：头像取姓名（空回退用户名）首字，`avatar_url` 有值才渲染图片、加载失败回落首字；尺寸默认 28px / sm 24px / lg 56px（`.avatar-sm` / `.avatar-lg`），装饰性头像 `aria-hidden`；`UserLink` 仅在 `user_id` 非空时链到 `/users/:id`（路径段编码），为空只展示内容，不嵌套在其它链接或按钮内。入口覆盖排行榜（含班级总览班内榜）、班级详情成员榜、团队成员表（含后台成员弹窗）、入队申请审批表、首页全站排行（整行 `RouterLink` 包 `UserAvatar`，有 `user_id` 时进成员主页、缺标识时回退 `/rank`，底部仍去 `/rank`）、任务成员进度表（头像链接）与后台用户管理表（头像链接 + 用户名）；团队成员表不再单列「主页」文字链接。
- 排行榜本人标识：`RankingTable` 在 `myRank` 非空时于表格上方渲染「我的排名」置顶条（名次、头像/姓名主页链接、`.me-tag`「我」、已解决题数、本周），不进入表体；`myRank` 为 `null`（教师、未激活/删除/测试账号、不在所选范围、空榜、旧后端缺 `my_rank`）时不渲染、不占位。主榜与班级总览班内榜同一套，班内榜随所选班级。表内按登录用户 id 高亮本人行（`rank-self-row`）并在姓名后标「我」，旧后端无 `my_rank` 时当前页的本人仍有高亮与「我」；首页全站排行保持仅在前 10 内标「我」，不加置顶条。
- 首页统计卡悬停/聚焦只改顶部光条、边框、底色、文字强调色与焦点环，不做 3D 倾斜、缩放、位移或扫光；切换 AC/提交不改变卡片几何。
- 动效兜底在 `src/assets/css/motion-stability.css`（业务样式之后、`report-print.css` 之前引入）：`prefers-reduced-motion: reduce` 下全站所有元素与伪元素的 transition / animation 近零时长（0.001ms）、无延迟、只播放一次；`.spin` / `.load-b` / `.spinner` / `.progress-in` 等无限循环动画停用并保留静态图形，`scroll-behavior: auto`；颜色、边框、可见性等即时反馈保留，正常动态偏好下既有动效不变。细则见 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)。
- 页面视觉不写进 `<style scoped>`，scoped 只写布局。
- 改页面必须过 3 主题 × 1440/390，无页面级横向滚动。

#### 文案

- 界面文案只服务使用者：说明后果、下一步与限制；不写实现细节，也不写维护者自证（例：不写「表头吸顶、可横向滚动」）。
- 代码注释只解释为什么（约束 / 坑 / 决策），不复述 UI 行为与 DOM 结构。
- 发现这类「小话」直接删，不保留成注释或测试断言。

### 3.4 状态

- 服务端状态在 feature composable：`ref` / `computed` + 显式轮询。
- 路由 chunk 预热集中在 app 层（`src/app/routePrefetch.ts`，`main.ts` 安装）：会话就绪后空闲按当前角色可访问路由预取，导航链接 hover/focus 预取目标；只调动态 import，不导航、不跑守卫、不发 API；按 loader Promise 去重、失败静默。
- 页面实例缓存白名单唯一来源 `src/app/routePageCache.ts`（`App.vue` 的 KeepAlive）：仅缓存 Home（`/`）、Tasks（`/tasks`）、Rank（`/rank`）、Teams（`/teams`）、Contests（`/contests`）、CultureList（`/culture`）6 个高频只读页，上限 8；会话 key 为「用户 id + 角色」，登录/退出/换号/角色变化重建缓存并销毁旧实例；其余页面（表单/编辑/登录/注册/详情/后台/轮询）不进 KeepAlive，保持原有挂载行为。表单/编辑/登录/轮询页不得加入白名单。
- 缓存页回访用 `shared/utils/activationRefresh.ts` 的 `useActivationRefresh(fn)` 在再次激活时后台刷新（首次激活跳过；默认每次激活刷新，可传 `intervalMs` 节流；异常吞掉）；刷新保留旧内容，仅在无旧数据时显示 `LoadingState`，数据层带请求序号丢弃旧响应（见 `useCursorList` / `useCultureArticles` / 详情 composable）。
- 首页四张列表卡（平台最近比赛、我的提交、公告、全站排行榜）用 `hasSettled` / `showInitialLoading` 区分首次加载与后台刷新：成功拿到结果（含空结果）后 `hasSettled=true`，回访或刷新在途保留当前空态 / 旧内容并在卡体标 `aria-busy="true"`，不再整卡换成 `LoadingState`；失败时清回未出结果，重试仍显示加载态。
- 动态路由参数（`/tasks/:id`、`/teams/:id`、`/culture/:id`、`/contests/:id`、`/users/:id`）A→B 切换复用组件实例：必须 `watch` 参数并清空上一实体后重载，不能只在 `onMounted` 取数；取数带序号/id 校验，晚到的旧响应不得覆盖当前实体；404/403 语义保持。用户主页换人用 `clearProfile()` 清空旧身份与班级、`useUserStats.resetUserStats()` 清空统计并作废旧响应；详情、统计、热力图与班级统计都带请求序号（`useUserStats` 的统计 / 平台统计 / 热力图按序号丢弃旧响应）。
- 游标列表统一用 `src/shared/composables/useCursorList.ts`：cursor 只从响应链接取、上一页靠后退栈、换筛选走 `reload()`；不在别处手写 trail 或切 cursor。
- 排行榜 `myRank` 由 `useRankings` 从当前 `page.my_rank` 派生（`useRankClasses` 同法取班内榜），不额外请求；加载中保留旧 page，`myRank` 与旧行一起保留到新响应；失败或清空后归 `null`，旧后端缺字段按 `null`。`my_rank` 是登录者自己在同一快照中的一行，不按名字比对、不在前端翻页查找。
- 轮询用 `setTimeout` 递归：未读 60s、导出 3s（超 2 分钟停止）；`document.hidden` 暂停，卸载清理。
- 全局客户端状态（用户、主题）放 Pinia；不用事件总线传业务数据。
- 主题落在 `<html data-theme>`，逻辑在 `shared/utils/theme.ts`。
- 删除 / 解散 / 归档要二次确认。

## 4. 命令

```bash
npm ci
npm run dev          # :3000，/api 原样代理到 :8000
npm run lint && npm run type-check && npm run test && npm run build
npm run gen:api      # 重生成 src/api/gen/types.ts
node packages/userscript/build.mjs --check
```

CI 门禁：gitleaks → `npm ci` → audit(high) → lint → format:check → test → build → `gen:api` diff。

沙箱受限时：Vitest 用 `--pool=threads`；`npm run build` 拆成 `build-only` + `type-check`。真栈 e2e / 视觉回归以 CI 为准，不用 mock 冒充验收。

## 5. 测试

| 改动                                                           | 验证方式                              |
| -------------------------------------------------------------- | ------------------------------------- |
| store / composable / 格式化 / 数据映射                         | 无 DOM 单测（逻辑在组件里就先抽出来） |
| 布局、样式、文案、页面组合与流程                               | 不写 DOM 断言，看真实页面             |
| 基础组件公开契约（props / emits / slots / 键盘 / 焦点 / ARIA） | 组件测试                              |
| 权限、状态迁移、数据语义（null 不当 0、「仅汇总」）            | 单测或组件测试                        |
| 几何问题（弹层出视口、碰撞）                                   | 浏览器测试测实际位置                  |

- 组件测试：Vitest + happy-dom + @vue/test-utils + MSW；测试放 `__tests__`，命名 `*.test.ts`。
- 视觉与布局不进单测：三主题 × 两宽度由 Playwright 截图与溢出断言覆盖。
- **测试红了先怀疑测试**：断言只写用户可观察的行为（谁能看、点了什么、失败给了什么下一步）。
- 不断言：DOM 结构、class、尺寸与位置、内部 ref/computed、文案措辞（规则性文字除外）。
- 改版让测试红，删断言，不要把旧布局修回去；需求变更先改测试再改实现。
- 禁止 `skip` / 放宽断言 / 删用例换绿。

## 6. 部署

- `dist/` 随发布脚本构建与发布；站点配置由模板渲染，不手改 `/etc/nginx`。
- 同源：`/api/*` 原样反代 `127.0.0.1:8000`（不改写成 `/v1`）；SPA 用 `try_files ... /index.html`。
- 油猴脚本随版本构建到 `/userscript/`，发版用 `--release` 过版本闸门。
- 细节见 [DEPLOYMENT.md](./DEPLOYMENT.md)；`deploy/.env` 不进 git。

## 7. 协作

1. **GitHub Flow（主干开发 + 短生命周期特性分支）**：`main` 是发布分支，只接受从 `dev/*` 合并进来的改动；不得直接提交或推送 `main`。
   - 每次开发从 `main` 拉新分支 `dev/<主题>`（例：`dev/sidebar-toggle`、`dev/install-page`），在该分支上完成全部工作。
   - 开发完成、CI 全绿后提 PR 合回 `main`：**squash 合并并删除分支**；一个 PR 一个主题。
   - 不使用长期开发线分支：`refactor/greenfield` 已停用，不在其上开发。
   - 发布从 `main` 打 tag（`vX.Y.Z`），部署按 tag reset。
2. 禁止 `|| true` / `continue-on-error` / 删检查项 / 放宽断言。
3. 不改生成物；契约变更后先更新 OpenAPI 源，再 `npm run gen:api`。
4. 不提交密钥 / Token / Cookie / 个人数据。
5. 视觉改动过三主题两宽度；不引入 UI 库或新依赖「顺手美化」。

### 提交信息

`type(scope): 摘要`，≤50 字、动词开头、不加句号；正文说为什么与影响，3~5 行；不复述 diff。

不写：阶段编号、讨论过程、「按负责人要求」、空话、AI 自述。页脚按需 `Refs:` / `BREAKING CHANGE:`。

### 文档

- 只写当前状态；计划、进度、踩坑不进仓库。
- 不引用工作区或兄弟仓，本仓自足。

## 8. 文档索引

| 文档                                   | 内容                                               |
| -------------------------------------- | -------------------------------------------------- |
| [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) | 视觉基线：token / 间距 / 断点 / 卡片 / 表格 / 五态 |
| [README.md](./README.md)               | 功能、本地开发、目录                               |
| [DEPLOYMENT.md](./DEPLOYMENT.md)       | 前端部署速览                                       |
| [CHANGELOG.md](./CHANGELOG.md)         | 版本变更                                           |
