# JUXFE Algo Frontend — 开发者与 AI 必读

> **这是前端仓库对 AI 和协作者的唯一权威说明。** 改代码前先读完这篇；其他文档各司其职，别在别处重复抄一份导致内容漂移。

## 一、项目一句话介绍

校队算法训练数据平台（JUXFE Algo / 枫零社）的 Vue 3 前端。负责把后端抓回来的刷题数据变成热力图、统计、排行榜、比赛矩阵、团队看板、站内私信和后台管理界面。前端不直接去抓任何 OJ。

- 上游来源：[WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（MIT，源自 CWXU-Algo）
- 配套后端：[Mrldr184/juxfe-algo-backend](https://github.com/Mrldr184/juxfe-algo-backend)
- 支持的 OJ：CodeForces、NowCoder、LuoGu、AtCoder、QOJ、LeetCode（仅支持力扣中国站 `leetcode.cn`）
- **阶段 1 能力边界**：力扣走服务端公开免登接口（生涯汇总 + 最近 30 条全状态提交，降级兜底最近 15 条 AC），不提供全历史流水，也不提供「去重提交题 / 去重过滤」精确值。
- **阶段 2 才生效**：洛谷 / QOJ 的浏览器同步插件尚未上线；阶段 1 前端只提供绑定入口和「洛谷用户名自动转数字 UID」的解析提示，页面文案不能假设插件已可用。

## 二、技术栈

Vue 3（`<script setup lang="ts">`）· TypeScript 5.9 · Vite · Pinia · Vue Router · Axios · ECharts + vue-echarts · DOMPurify · 纯 CSS 变量（没有 Tailwind、没有预处理器、没有第三方 UI 组件库）· Node `^20.19.0 || >=22.12.0`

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
├── assets/css/    # 四套主题变量、响应式字号、全局样式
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

- 登录态是后端种下的 HttpOnly Cookie（`juxfe_sid`），前端不碰令牌；登录、退出、检查登录态都走 `API.user.auth.login / logout / me`。
- `http.ts` 拦截到 `401` 会自动清空 `useUserStore` 并防抖跳转到 `/login?redirect=<当前页>`（对 `/api/user/auth/me`、登录和注册接口豁免，防止死循环）。
- `useUserStore().ensureInitialized()` 会并发去重调用 `/api/user/auth/me` 恢复登录态；失败时不缓存失败结果，允许重试。

### 3. 路由和角色守卫

- 页面组件全部用动态 `import()` 懒加载。
- 除了标了 `meta.public` 的 `/login` 和 `/register`，其他页面都要先恢复会话，没登录就跳去登录页。
- **角色编号（2026-12-03 负责人定稿）**：`0 = 普通用户`、`1 = 教练 / 教师`、`2 = 管理员`；唯一真相源是 `src/utils/role.ts`，页面禁止手写 1/2 数字。
- `adminGuard` 只放管理员（`roleId === 2`）；`coachGuard` 放管理员或教练（`roleId === 2 || roleId === 1`）。业务代码里一律用 `useUserStore().isAdmin / isCoach` 或 `isAdminRole() / isCoachRole()` 判断。

### 4. 状态、主题与提示

- `useUserStore` 管当前用户信息和 `isAdmin`/`isCoach` 判断（退出登录时会一起清干净）；角色编号 ↔ 权限的换算只在 `applyAuthUser` 里做一次。
- 主题靠 `<html data-theme>` 切换，4 套配色变量在 `src/assets/css/theme.css`，字号断点在 `src/assets/css/fontsize.css`，常用响应断点 `1024 / 860 / 640 / 480`。
- Toast 走事件总线：`src/utils/toast.ts` 发 `CustomEvent`，`ToastNotification.vue` 接住显示。
- 页脚的 `__GIT_HASH__` 和 `__GIT_DATE__` 是构建时由 `vite.config.ts` 注入的。

## 六、UI 规范（强制遵守，不能改外观）

- **按钮统一用 `src/components/ui/AppButton.vue`**，不要在页面里新造 `.xxx-btn` 按钮视觉样式（就算留类名也只管排版位置，不管颜色、字体、圆角和 hover）。
- **颜色一律用主题 CSS 变量**，禁止写死新色值；**字体继承全局字体**，禁止局部改成 system-ui、Arial 或微软雅黑。
- **hover 规则**：普通和主按钮变当前主题色，危险按钮变 danger 红色。
- **平台中文名统一**：平台展示名一律取 `src/utils/platform.ts` 的 `getPlatformLabel`（力扣 / 洛谷 / 牛客…），禁止在页面里手写平台名映射，避免再出现英文 `LeetCode`。
- **卡片别写死高度**：普通卡片随内容自然撑开；超宽表格、热力图和长字段必须在卡片内部滚动或换行，绝对不能戳出卡片外面。
- **改页面必须检查 4 套主题和手机宽度**，整页不能出现横向滚动条。
- **保持现有页面视觉风格和 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) 完全一致，不引入第三方 UI 组件库**。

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

| 文档                | 给谁看      | 写什么                                 |
| ------------------- | ----------- | -------------------------------------- |
| `AGENTS.md`（本篇） | AI 和开发者 | 目录、命令、鉴权、UI 规范、协作红线    |
| `CLAUDE.md`         | Claude Code | 短指针，指向本文                       |
| `DESIGN_SYSTEM.md`  | 开发者 + AI | 按钮、卡片、主题和页面布局细节         |
| `README.md`         | 新人 / 访客 | 项目功能、本地开发、代理约定、开源协议 |
| `DEPLOYMENT.md`     | 运维        | 前端与 Nginx 部署一页速览              |
| `CHANGELOG.md`      | 所有人      | 历史版本变更记录                       |

> 服务器完整部署、备份恢复和 Cookie 巡检步骤，见后端仓库 `deploy/QUICKSTART.md`。
