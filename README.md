# JUFE Algo Frontend

<p align="center"><img src="./public/jufe-logo-banner.png" alt="JUFE Algo" width="240" /></p>

[![Frontend CI](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml)
[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

> **校队算法训练数据平台（JUFE Algo / 枫零社）前端**：Vue 3 + TypeScript + Vite，展示 6 个 OJ 的刷题统计 / 热力图 / 排行榜 / 班级与团队 / 任务 / 比赛 / 文化 / 赞助与经费 / 公告与后台管理（后台含枫零基金只读台账），并承载洛谷 / QOJ 插件授权页。**前端不直接抓任何 OJ。**
>
> 版本记录：[CHANGELOG.md](./CHANGELOG.md)

## 界面预览

> 截图来自 v11 基线，数据为本地 mock（虚构人名），不含真实学生信息。

| 首页 · 1440                                           | 首页 · 390                                               |
| ----------------------------------------------------- | -------------------------------------------------------- |
| ![首页（1440）](./docs/screenshots/v11-home-1440.png) | ![首页（手机 390）](./docs/screenshots/v11-home-390.png) |

| 我的资料                                             | 比赛详情                                                    | 全组状态                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| ![我的资料](./docs/screenshots/v11-profile-1440.png) | ![比赛详情](./docs/screenshots/v11-contest-detail-1440.png) | ![全组状态](./docs/screenshots/v11-coach-overview-1440.png) |

![酱菜红主题首页](./docs/screenshots/v11-jufe-1440.png)

## 当前状态

代码按 `app / pages / features / shared` 四层组织，接口只走生成客户端。**进度表不随仓库维护**；页面与路由以 [`src/app/router/index.ts`](./src/app/router/index.ts) 与 [`src/app/nav.ts`](./src/app/nav.ts) 为准。

后台名单导入（`/dashboard/roster`）按「上传即写入 + 导入日志」工作：选择名单类型 / 来源与文件后直接导入，页面展示本次计数与历史日志，不再有预览 / 确认提交两步。

个人资料页（`/me/profile`）用户名可自行修改、姓名只读、不显示邮箱；他人资料页的班级空值显示“暂无信息”，团队归属显示队名 / 角色 / 加入时间。

## 技术栈

- **Vue 3.5**（`<script setup lang="ts">`）+ **TypeScript 5.9** + **Vite 8**
- **Pinia**（登录态 / 主题）+ **vue-router**（history + 守卫）
- **openapi-fetch**（生成客户端）+ feature composable（`use<X>.ts`：`ref`/`computed` 持有服务端状态，游标分页与轮询手写在 composable 里）；**当前没有 vue-query**
- **openapi-typescript** 生成类型（`src/api/gen/types.ts`，禁止手改）
- ECharts + vue-echarts；Markdown 用 `marked` + `DOMPurify`
- **纯 CSS 变量**（无 Tailwind、无预处理器、无第三方 UI 组件库）；三主题：白天 / 夜间 / 酱菜红
- **Node 22.12+**（`engines >=22.12 <23`，`.nvmrc` = 22.23.5，`packageManager` = npm 10.9.9）
- 运行期依赖全部声明在 `dependencies`（含 `openapi-fetch`、`@fortawesome/fontawesome-svg-core`；`@tanstack/vue-query` 已按代码事实移除 —— 全仓 0 引用，详见 [AGENTS.md](./AGENTS.md) §一 口径声明）；v1 遗留的 Axios / crypto-js 与未引用的字体包已移除，`npm audit --omit=dev --audit-level=high` 是 CI 门禁

## 目录

| 目录                   | 放什么                                                                                                                                                                                                                                                   |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`             | 入口与壳：`router/index.ts`（路由 + 守卫）、`nav.ts`、`layout/`、`ErrorBoundary.vue`                                                                                                                                                                     |
| `src/pages/`           | 路由级页面（按目录懒加载；只做编排，不写 HTTP）                                                                                                                                                                                                          |
| `src/features/`        | 17 个域：auth / home / users / team / oj / stats / rank / contest / task / culture / content / exports / foundation / admin-*（拆为 `admin-classes` / `admin-ops` / `admin-roster` / `admin-users`）；`org` 能力在 `users` / `admin-classes`（收口过渡） |
| `src/shared/`          | `api/`（openapi-fetch client + problem/CSRF/401）、`stores/`、`ui/`（AppButton / 五态）、`utils/`                                                                                                                                                        |
| `src/api/gen/`         | openapi-typescript 生成类型（禁止手改）                                                                                                                                                                                                                  |
| `src/assets/css/`      | `theme.css`（唯一调色板）、`design-system.css`、`table.css`、`navagation.css`、`fontsize.css`                                                                                                                                                            |
| `packages/userscript/` | 洛谷 / QOJ 油猴脚本源码、构建与模拟（独立 package）                                                                                                                                                                                                      |
| `e2e/`                 | Playwright：真栈链路 + `visual/` 视觉 / a11y                                                                                                                                                                                                             |
| `deploy/`              | 前端部署脚本                                                                                                                                                                                                                                             |
| `docs/screenshots/`    | README 预览截图（不参与打包）                                                                                                                                                                                                                            |

## 快速开始

### 环境要求

- **Node.js 22.12+**（`.nvmrc` = 22.23.5；npm 10.9.9）。
- 联调真实接口时，本机需要同源的 API 服务监听 `http://127.0.0.1:8000`；`npm run dev` 的 `/api` 代理指向它。

### 本地开发

```bash
npm ci          # 严格按 package-lock 安装
npm run dev     # http://127.0.0.1:3000
```

`vite.config.ts` 把 `/api` **原样**代理到 `http://127.0.0.1:8000`（不做 `/api → /v1` 改写）；浏览器只访问同源 `/api`，本地 Cookie 登录态可直接用。

### 常用命令

| 命令                                                        | 作用                                                                         |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `npm run dev`                                               | 本地开发服务（端口 / 代理见 `vite.config.ts`）                               |
| `npm run build`                                             | `vue-tsc` 类型检查 + 生产打包到 `dist/`（CI 用这个）                         |
| `npm run build-only`                                        | 只打包，不做类型检查                                                         |
| `npm run type-check`                                        | 只做 TypeScript / Vue 类型检查                                               |
| `npm run lint`                                              | ESLint（含 features / pages 边界规则）                                       |
| `npm run test`                                              | Vitest 单元 / 组件测试                                                       |
| `npm run format:check`                                      | Prettier 只检查（CI 必跑）                                                   |
| `npm run gen:api`                                           | 从后端 OpenAPI 重新生成 `src/api/gen/types.ts`                               |
| `npm run e2e`                                               | Playwright 真栈链路（需先起栈并设置 `E2E_BASE_URL` / `E2E_BACKEND_URL`）     |
| `npm run e2e:stack -- up`                                   | 起一次性 e2e 栈（`migrate` + `seed` + `serve` + `vite dev`；`-- down` 清理） |
| `npx playwright test -c playwright.visual.config.ts --list` | 视觉 / a11y 用例清单（无浏览器时用）                                         |

### 测试

- **Vitest + MSW**：组件 / 纯函数 / 流程；测试文件在 `src/**/__tests__`。
- **Playwright**：`e2e/` 跑真栈关键链路（登录 / 任务 / 团队 / 名单等；先 `npm run e2e:stack -- up`，再按脚本提示带 `E2E_*` 环境变量跑 `npx playwright test`）；`e2e/visual/` 跑三主题 × 1440 / 390 截图与 axe a11y，用 `playwright.visual.config.ts`，只 mock 页面 API、不依赖后端。真栈 e2e 归 CI nightly / 发布前。

### 代码生成

- 生成类型的输入是服务端 OpenAPI 契约。
- 本仓 `npm run gen:api` 生成 `src/api/gen/types.ts`；该文件提交进仓，CI 会检查「契约变了但类型没重生成」。
- **不要手改生成类型**，也不要在页面里 import 它（只允许 feature 的 `api.ts` 使用）。

## 部署

- 前端 `dist/` 随发布脚本一起构建与发布；站点配置由发布仓模板渲染，**不要上服务器手改 `/etc/nginx`**。
- 同源部署：`/api/*` 原样反代到 `127.0.0.1:8000`；SPA 用 `try_files ... /index.html`。
- 油猴脚本随版本构建，静态发布到 `/userscript/`（`packages/userscript/build.mjs --release`，需 bump 版本）。
- 部署细节见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

## 其他文档

- 开发者 / AI 必读：[AGENTS.md](./AGENTS.md)
- 视觉与布局规范：[DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）
- 前端部署速览：[DEPLOYMENT.md](./DEPLOYMENT.md)
- 历史版本变更：[CHANGELOG.md](./CHANGELOG.md)

## 开源协议与致谢

本项目采用 **MIT License** 开源（详见 [LICENSE](./LICENSE)，完整保留原始版权行 `Copyright (c) 2020 go-kratos`）。

### 上游来源

- 前端改自 [WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（MIT）。
- 配套后端改自 [WUSTACM/WUST-Algo-tracker](https://github.com/WUSTACM/WUST-Algo-tracker)。

### 主要依赖

Vue 3、vue-router、Pinia、Vite、TypeScript、ECharts + vue-echarts、`openapi-fetch` / `openapi-typescript`、marked、DOMPurify、Vitest、Playwright、MSW、esbuild（userscript 构建）等；精确版本见 [package.json](./package.json) / `package-lock.json`，各依赖 SPDX 协议以包自带 `LICENSE` 为准。
