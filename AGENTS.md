# JUFE Algo Frontend — AGENTS.md

本仓唯一权威说明。视觉基线看 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)，使用/启动看 [README.md](./README.md)，发布看 [DEPLOYMENT.md](./DEPLOYMENT.md)。

## 技术栈

Vue 3（`<script setup lang="ts">`）+ TypeScript + Vite 8 + Pinia + vue-router + openapi-fetch 生成客户端。**没有 vue-query**、Axios；服务端状态在 feature 的 `use<X>.ts` 用 `ref/computed` 与显式轮询维护。样式是 CSS 变量三主题（light / dark / jufe）；西文/数字 Inter，中文系统无衬线，图标 `@lucide/vue`。

Node 22.12+（`.nvmrc` 22.23.5，npm 10.9.9）；精确包版本看 `package.json`。

## 命令

```bash
npm ci
npm run dev          # :3000，/api 原样代理到 127.0.0.1:8000
npm run lint && npm run type-check && npm run test && npm run build
npm run gen:api      # 从后端 OpenAPI 重生成 src/api/gen/types.ts
```

沙箱受限时用 `npx vitest run --pool=threads`，`type-check` 与直接 `vite build` 分开跑。真栈 e2e 与视觉/axe 在 CI 以 Playwright 为准；`npm run build` 的 `run-p` 在受限 Windows 可能因 spawn EPERM 失败，不代表代码失败。

## 目录

- `src/app/` 路由（`router/index.ts`）、菜单（`nav.ts`，唯一菜单源）、布局、路由预热。
- `src/pages/` 路由级编排，不做 HTTP、不 import 生成类型。
- `src/features/` 16 个领域：api/use/composable/components。页面只 import feature 的 `index.ts`；feature 之间只允许经对方桶 `@/features/<域>`，禁止深路径（ESLint 拦），跨域组合放页面；`features/home` 与 `rank` 对 `admin-classes`/`stats` 的跨域桶引用属已知遗留。
- `src/shared/` api client/stores/ui/utils（禁止反向 import features/pages/app）；会话 store 在 `shared/stores/auth.ts`，只声明 `SessionApi` 端口、由 `main.ts` 注入 `sessionApi`，漏注入即抛错；`src/api/gen/types.ts` 是生成物，禁止手改。
- `src/assets/css/`：`theme.css` 唯一调色板；`design-system.css` 公共类/断点；`home-heatmap.css`、`rank-self.css`、`contests*.css`、`motion-stability.css`、`report-print.css`。
- `packages/userscript/` 独立插件包；`e2e/` Playwright 真栈 + visual；`deploy/`。

## 数据层

- 请求只在 `features/<domain>/api.ts`：生成类型 → 领域模型（RFC3339 → Date、problem、cursor）。页面不直接 `fetch`。
- 错误统一 problem+json：401 client 清 store 跳登录；403 用 `NoPermission`/错误态；4xx/5xx 用错误态或 Toast。会话是 HttpOnly Cookie，不落浏览器存储；写请求带 CSRF。
- 服务端返回的口径不重算：周期报告只读 `sections` 的 `comment`/数值；OJ 同步只读 `/api/oj/sync-overview` 的平台顺序、状态、可用 action 和摘要，不按平台拼行或重算。
- 游标列表统一 `shared/composables/useCursorList.ts`（cursor 只取响应链接，换筛选 `reload()`）。
- 首页四张卡已有结果后保留内容/空态再后台刷新（`hasSettled`/`showInitialLoading`）；缓存页回访用 `useActivationRefresh`。
- `useRankings`/`useRankClasses` 从当前响应 `my_rank` 派生 `myRank`，不额外请求；加载中与旧行一起保留，失败/缺字段归 null。
- 动态路由参数（tasks/teams/culture/contests/users）切换时清旧实体并用请求序号丢弃晚到响应；用户主页用 `clearProfile()`/`resetUserStats()`。
- 角色判断只用 auth store（`isAdmin`/`isAssistant`/`isTeacher`/`isStaff`，字符串枚举）；`shared/utils/role.ts` 只做枚举→中文标签，未知值原样返回。公开页只有 /login /register；其余路由先 `auth.ensureInitialized()`；staff/admin 守卫不满足跳 /403，最终权限以后端为准。

## UI 与交互

- 视觉/排版/间距/颜色/动效以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) 为当前基线；改页面必看三主题 × 1440/390，无页面级横向滚动，移动端主操作必须可达。
- 五态用 `states/`。`LoadingState` 挂载后 300ms 内不可见、暂停动画；超过阈值才显示。首次加载用同形骨架，刷新/换筛选/翻页保留旧内容并标 `aria-busy`；已有结果含空结果后再回访不闪骨架。
- 首页统计卡、排行榜置顶条/[我]/定位、热力图控件、无意义加载态的细节全部在 DESIGN_SYSTEM；不要改回旧实现。动效稳定性在 `motion-stability.css`：`prefers-reduced-motion: reduce` 下动画/过渡禁用或即时完成，颜色/边框/可见性反馈保留。
- 人员入口统一 `UserAvatar`/`UserLink`：只对非空 user_id 建链，不嵌套链接，头像装饰；OJ 外链只用固定 https 模板 + encodeURIComponent，不渲染未知/空白/控制字符。首页排行只在前 10 内加「我」。
- 界面文案只服务使用者：写后果、下一步、限制；不写实现细节或自证（不写“可横向滚动”）。`aria-label` 也只写对象名。
- 组件公开 prop/emit/slot、键盘、焦点、ARIA 由组件测试锁；布局/几何放 Playwright visual。不要在单测里断言 px/DOM/class。

## 状态与协作

- 服务端状态由 feature composable 持有；主题写 `<html data-theme>`，逻辑 `shared/utils/theme.ts`。轮询用递归 setTimeout，页面隐藏暂停、卸载清理。
- 缓存白名单唯一来源 `src/app/routePageCache.ts`：只缓存 Home/Tasks/Rank/Teams/Contests/CultureList 6 页，上限 8；表单/编辑/登录/轮询页不缓存。会话 key = 用户 id + 角色，切换时重建。
- 路由懒加载、菜单/路由同源；旧后台路径用永久 redirect 到 /dashboard/*。
- 改版导致旧测试红：先判断是不是锁了旧界面，是则更新/删除旧断言，不要回退新界面；禁 skip、禁放宽断言。改完至少跑 type-check、相关 Vitest、Prettier、ESLint；真视觉以 CI 为准。
- 提交与分支按根 AGENTS 的 GitHub Flow；一个 PR 一个主题；生成物与契约同 PR。只写当前状态文档；注释只解释为什么，不写版本号、日期、W 编号、过程自白。

## 文档

[README.md](./README.md) · [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) · [DEPLOYMENT.md](./DEPLOYMENT.md) · [CHANGELOG.md](./CHANGELOG.md) · [packages/userscript/README.md](./packages/userscript/README.md)
