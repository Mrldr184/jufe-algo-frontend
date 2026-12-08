# JUFE Algo Frontend — 开发者与 AI 必读

> ⚠️ **2026-12-07 greenfield 全量重构中（预发布，无旧数据兼容/无回滚）**：新前端将按 feature 模块 + 生成客户端重写（见后端仓 docs/架构重构/00/03/08）；本文件描述旧 v1 实现，仅作业务知识/设计系统参考。

> **这是前端仓库对 AI 和协作者的唯一权威说明。** 改代码前先读完这篇；其他文档各司其职，别在别处重复抄一份导致内容漂移。
>
> **状态（2026-12-04 起，换皮验收前）**：本轮换皮中：视觉规范以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）为准，「不改外观」红线**暂停**；负责人验收通过后恢复该红线，基线改为新规范。恢复条件见 §六 末尾 TODO。

## 一、项目一句话介绍

校队算法训练数据平台（JUFE Algo / 枫零社）的 Vue 3 前端。负责把后端抓回来的刷题数据变成热力图、统计、排行榜、比赛矩阵、团队看板、站内私信和后台管理界面。前端不直接去抓任何 OJ。

- 上游来源：[WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（MIT）
- 配套后端：[Mrldr184/jufe-algo-backend](https://github.com/Mrldr184/jufe-algo-backend)
- 支持的 OJ：CodeForces、NowCoder、LuoGu、AtCoder、QOJ、LeetCode（仅支持力扣中国站 `leetcode.cn`）
- **阶段 1 能力边界**：力扣走服务端公开免登接口（生涯汇总 + 最近 30 条全状态提交，降级兜底最近 15 条 AC），不提供全历史流水，也不提供「去重提交题 / 去重过滤」精确值。
- **阶段 2 才生效**：洛谷 / QOJ 的浏览器同步插件尚未上线；阶段 1 前端只提供绑定入口和「洛谷用户名自动转数字 UID」的解析提示，页面文案不能假设插件已可用。

## 二、技术栈

Vue 3（`<script setup lang="ts">`）· TypeScript 5.9 · Vite · Pinia · Vue Router · Axios · ECharts + vue-echarts · DOMPurify · 纯 CSS 变量（没有 Tailwind、没有预处理器、没有第三方 UI 组件库）· Node **22.12+**（`engines: >=22.12 <23`，`.nvmrc` = 22.23.5，`packageManager: npm@10.9.9`）；本机可用 `.tmp/w0-smoke/node22`（v22.23.5）

## 三、平时常用的命令

```bash
npm ci               # 严格按 lockfile 装依赖（不要随手用 npm install）
npm run dev          # 起本地开发服务（代理规则在 vite.config.ts）
npm run build        # 类型检查 + 生产打包
npm run build-only   # 只打包，不做类型检查
npm run type-check   # 只做 TypeScript 类型检查（vue-tsc）
npm run lint         # ESLint 检查
npm run format       # Prettier 自动格式化
npm run format:check # Prettier 只检查不改文件（CI 会跑）
npm run test         # Vitest 单元测试
npm run preview      # 本地预览打包结果
```

提 PR 后 GitHub CI（`.github/workflows/ci.yml`）会依次跑：gitleaks 扫描（全提交历史）→ `npm ci` → `npm audit` → shellcheck → 文档检查（`.github/scripts/check-docs.sh`）→ `lint` → `format:check` → `test` → `build`。

## 四、目录怎么分的

```text
src/
├── views/         # 页面组件（一路由一文件，Dashboard/ 是后台管理页，Contest/Problem 为详情页）
├── components/    # 可复用组件（热力图、排行、图表等）
│   └── ui/        # 统一基础组件（AppButton 等）
├── stores/        # Pinia 状态：useUserStore（登录态）、useBotLogStore
├── router/        # 路由与登录/权限守卫
├── utils/         # 接口封装（api.ts / http.ts）、口径与日期工具（verdict / date / trainingStatus）、Toast
├── assets/css/    # 三套主题 token（theme.css）、设计系统（design-system.css）、历史字号
└── sql/           # 辅助 SQL（不参与打包）
deploy/            # 前端部署脚本和 Nginx 模板
.github/scripts/   # check-docs.sh：CI 文档检查脚本
```

## 五、写代码必须知道的 5 个架构约定

### 1. 发请求和报错提示

- 所有接口都收在 `src/utils/api.ts` 的 `API` 类里（分 `API.user.*`、`API.core.*`、`API.agent.*`），底层统一走 `src/utils/http.ts` 的 `httpClient`（超时 15 秒，`withCredentials: true`）。
- 浏览器会自动携带同源会话 Cookie，**不要自己手写 Authorization 请求头，也不要把任何令牌存进浏览器存储**。
- 统一返回 `stdResponse<T>`（`{ message, success, data }`）。给用户看错误提示时，必须用 `Toast.stdResponse` 或 `normalizeApiError`，把 401/403/404/5xx 转成说人话的中文提示，别只弹一句干巴巴的“操作失败”。
- 记控制台错误日志只许用 `logApiError` 打 `{ status, url, message }`，**别把整个 axios error 对象和响应体直接 `console.error` 出来**。
- 登录/注册/改密前会先用 `src/utils/hash.ts` 算一次 SHA-256 再发给后端。

### 2. 登录态与 401 统一跳转

- 登录态是后端种下的 HttpOnly Cookie（`jufe_sid`），前端不碰令牌；登录、退出、检查登录态都走 `API.user.auth.login / logout / me`。
- `http.ts` 拦截到 `401` 会自动清空 `useUserStore` 并防抖跳转到 `/login?redirect=<当前页>`（对 `/api/user/auth/me`、登录和注册接口豁免，防止死循环）。
- `useUserStore().ensureInitialized()` 会并发去重调用 `/api/user/auth/me` 恢复登录态；失败时不缓存失败结果，允许重试。

### 3. 路由和角色守卫

- 页面组件全部用动态 `import()` 懒加载。
- 除了标了 `meta.public` 的 `/login` 和 `/register`，其他页面都要先恢复会话，没登录就跳去登录页。
- **角色编号（2026-12-05 二期定稿）**：`0 = 学生`、`1 = 助教（原「教练」改称呼，仍有 OJ）`、`2 = 管理员`、`3 = 教师（真老师，无 OJ）`；唯一真相源是 `src/utils/role.ts`，页面禁止手写数字。
- `adminGuard` 只放管理员（`roleId === 2`），`/dashboard` 父路由已改它；`teacherGuard` 放教师/助教/管理员（`/coach/overview` 全组状态）；`adminGuard` 不允许教师/助教进后台。业务代码里一律用 `useUserStore().isAdmin / isCoach / isTeacher` 或 `isAdminRole() / isCoachRole() / isTeacherRole()` 判断。

### 4. 状态、主题与提示

- `useUserStore` 管当前用户信息和 `isAdmin`/`isCoach`/`isTeacher` 判断（退出登录时会一起清干净）；角色编号 ↔ 权限的换算只在 `applyAuthUser` 里做一次。
- 主题靠 `<html data-theme>` 切换，三套配色（白天 / 夜间 / 酱菜红）在 `src/assets/css/theme.css`、切换逻辑在 `src/utils/theme.ts`；字号在 `src/assets/css/fontsize.css`（老页面仍用）；常用响应断点 `1200 / 1024 / 860 / 640 / 480`。
- Toast 走事件总线：`src/utils/toast.ts` 发 `CustomEvent`，`ToastNotification.vue` 接住显示。
- 页脚的 `__GIT_HASH__` 和 `__GIT_DATE__` 是构建时由 `vite.config.ts` 注入的。

## 六、UI 规范（强制遵守；本轮换皮中）

> 本轮换皮中：视觉规范以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）为准，「不改外观」红线**暂停**；负责人验收通过后恢复该红线，基线改为新规范。

- **先看基线**：任何视觉 / 布局改动以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）为唯一权威。规格 demo 是内部文档 `docs/前端ui重构与后端小改/prototype/layout-v11.html`（不在本仓库，**不要写成 Markdown 相对链接**）。
- **按钮统一**：新代码一律用 `src/components/ui/AppButton.vue`（`variant` = default / primary / danger / ghost；`size` = sm / md / lg / icon），不要在页面里新造 `.xxx-btn` 视觉样式（留类名只许管排版位置）。
- **颜色只走主题变量**（`theme.css`）：`--bg / --bg-2 / --card / --card-2 / --card-3 / --line / --line-soft / --ink / --ink-2 / --ink-3 / --accent / --primary / --ok / --bad / --warn / --oj-*`；禁止写死新色值。老变量名（`--background-color-*`、`--neon-cyan` 等）只给未重画页面兜底，**新代码禁用**。
- **三套主题**：白天 / 夜间 / 酱菜红（`<html data-theme="light|dark|jufe">`）；四档切换（系统 / 白天 / 夜间 / 酱菜红）在侧栏底部，逻辑在 `src/utils/theme.ts`。**改页面必须检查 3 套主题**。
- **字体继承全局**：正文 `--font`（系统无衬线）、题号 / 代码 `--mono`；禁止局部改成 system-ui、Arial 或微软雅黑。
- **字重**：正文默认 `500`（`--fw-body`），卡头 / 表头 / 标签 / 选中态用 `600`（`--fw-medium`），标题 / 主数字 / 徽章用 `700`（`--fw-bold`），数字列用 `600` + `tabular-nums`（`--fw-num`）；不要写死 400 的裸字重（2026-12-05 验收反馈：小字太细看不清）。
- **间距只用 4 / 8 / 12 / 16 / 20 / 24 / 32**；**断点只用 1200 / 1024 / 860 / 640 / 480**；隐列用 `.hide-1200 / .hide-1024 / .hide-860 / .hide-640 / .hide-480`，不要在页面里手写自造断点。
- **卡片**：14px 圆角 + 1px 边框 + **无重阴影**；卡头固定 40px；普通卡片不写死 `height`（用 `min-height`），超宽表格、热力图和长字段必须在卡片内部滚动或换行，绝不戳出卡片。
- **表格行高 40–48**：排行榜 40 / 比赛列表与全组状态 48 / OJ 列表 40；数值列右对齐并加 `.num`。
- **五态统一**：空态 `EmptyState`（40px 图标 + 一句原因 + 一个动作）；加载态 `LoadingState`（卡头 12px 转圈 + 150px 占位，不整页遮罩）；错误态 `ErrorState`（卡内 56px 错误条 + 重试，不弹 Toast）；无权限 `NoPermission`（整页 403 卡 + 两个出口）；**长文本单行省略 + `title`，数值列不省略**。
- **平台中文名统一**：一律 `src/utils/platform.ts` 的 `getPlatformLabel`（力扣 / 洛谷 / 牛客…），禁止页面里手写映射；OJ 色点用 `--oj-*` 变量，不写死 hex。
- **验收**：每页 3 套主题 × 1440×900 与 390 宽，整页不能出现横向滚动条；公共类的视觉样式不许在页面 `<style scoped>` 里重写（scoped 只写布局）。
- **不引入第三方 UI 组件库**；本轮不新增依赖（`package.json` 不动）。
- **TODO（换皮验收后恢复红线）**：负责人明确验收本轮换皮后，删除本页开头的「本轮换皮中」状态标记与本条 TODO，把「不改外观」恢复为强制项——对比基线改为 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）；同时删除 `CHANGELOG.md` 顶部对应的 TODO 行。

## 七、协作和发版的 3 条死规矩

### 1. 千万别上服务器手改 Nginx 或删目录

线上更新统一在后端仓库跑全量发版脚本（前后端一起发，失败自动回滚）：

```bash
cd /opt/wust-algo/tracker && git pull
cd /opt/wust-algo/frontend && git pull
cd /opt/wust-algo/tracker

bash deploy/scripts/preflight.sh
bash deploy/scripts/deploy-release.sh
```

- 只有单独重刷前端时，才在前端目录跑 `bash deploy/scripts/deploy-frontend.sh`。
- Nginx 配置全部由 `deploy/nginx/` 模板渲染（`/api/user/`、`/api/core/`、`/api/agent/` 统一反代到 `127.0.0.1:8000` 并拼 `/v1`），不要手改 `/etc/nginx/sites-available/*`。
- `deploy/.env` 没进 git，不要 `rm -rf` 仓库目录。

### 2. 本地全跑绿再 push

改完代码或文档，推之前先在本地跑完这几句（特别是 Prettier，CI 查得很严）：

```bash
npm run lint
npm run format:check
npm run test
npm run build
bash .github/scripts/check-docs.sh
```

### 3. 走 PR 流程，合并完删分支

- 分支按 `fix/xxx`、`feat/xxx`、`docs/xxx` 命名。
- 推送 → 提 PR → 等 GitHub CI 全绿再 squash 合并。
- 合并后确认远端只剩 `main`：

```bash
git ls-remote --heads origin   # 应该只剩 refs/heads/main
```

- 遇到 CI 或脚手架有问题，修好再提 PR，别删检查项或用 `|| true` 糊弄。

## 八、本仓库其他文档

| 文档                | 给谁看      | 写什么                                                |
| ------------------- | ----------- | ----------------------------------------------------- |
| `AGENTS.md`（本篇） | AI 和开发者 | 目录、命令、鉴权、UI 规范、协作红线                   |
| `CLAUDE.md`         | Claude Code | 短指针，指向本文                                      |
| `DESIGN_SYSTEM.md`  | 开发者 + AI | v11 基线：token、间距、断点、卡片、表格、五态、长文本 |
| `README.md`         | 新人 / 访客 | 项目功能、本地开发、代理约定、开源协议                |
| `DEPLOYMENT.md`     | 运维        | 前端与 Nginx 部署一页速览                             |
| `CHANGELOG.md`      | 所有人      | 历史版本变更记录                                      |

> 服务器完整部署、备份恢复和 Cookie 巡检步骤，见后端仓库 `deploy/QUICKSTART.md`。

## 九、二期 F6 后台管理速查（2026-12-05）

后台入口 `/dashboard`（**仅管理员**，`adminGuard`；教师/助教访问被拦回首页）。后台首页 7 张卡片 + 待办数 = 文化待审（`/core/culture/badge`）+ 失败导入批次数（`/user/admin/roster/batches?status=failed`），侧栏「后台管理」红点同口径（`utils/admin.ts` 的 `ADMIN_TODO_EVENT`）。

| 页面     | 路由                  | 主要接口                                                                                                                   |
| -------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 名单导入 | `/dashboard/roster`   | `API.admin.roster.{template,preview,commit,batches}`（multipart + Blob 模板下载）                                          |
| 班级管理 | `/dashboard/classes`  | `API.user.classes.list`（staff 可读）、`API.admin.classes.{create,update,remove,merge}`、`API.admin.org.setTerm`           |
| 用户管理 | `/dashboard/users`    | `API.admin.user.{list,updateOrg,resetPassword}`（改学号二次确认、临时密码弹窗）+ 页头群发消息 `API.user.message.broadcast` |
| 团队管理 | `/dashboard/teams`    | `API.admin.team.{list,disband,memberRemove}` + `API.user.team.detail` 取成员                                               |
| 文化审核 | `/dashboard/culture`  | 复用 `components/culture/CultureReviewQueue.vue`（与 `/culture/review` 同逻辑）                                            |
| 任务管理 | `/dashboard/tasks`    | `API.admin.task.list` + `API.core.task.archive`（管理员归档）                                                              |
| 教师账号 | `/dashboard/teachers` | `API.admin.user.list({roleId:"3"})` + 禁用/启用/重置密码                                                                   |

- **旧版后台页保留**：`/dashboard/statistics`、`/dashboard/system`、`/dashboard/bulletin`（旧版 BaseLayout 模板，过渡用）；旧 `/dashboard/user` 重定向到 `/dashboard/users`，`Dashboard/User.vue` 已删除；其中「群发消息」能力已迁到用户管理页头（管理员）。
- **跨页集成**：`/profile?id=` 他人团队改用 `GET /user/team/of-user`（只读队名，不展示成员/学号）；建任务「班级」从手填 ID 改为 `GET /user/classes` 下拉多选（B6）；排行榜用户行展示班级/团队列、班级详情「任务完成情况」用 `GET /core/task/target-summary`（B7）。
- **测试**：`utils/__tests__/admin.test.ts`（文案/学期/学号双格式/待办汇总/事件）、`adminApi.test.ts`（后台接口契约）、`statistics.test.ts`（榜单组织字段）。
- **权限**：所有后台写操作由后端二次校验（403 中文提示）；前端仅按角色隐藏入口，不把隐藏当权限。
