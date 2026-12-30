# JUFE Algo Frontend

<p align="center"><img src="./public/jufe-logo-banner.png" alt="JUFE Algo" width="240" /></p>

[![Frontend CI](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml)
[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

> **校队算法训练数据平台（JUFE Algo / 枫零社）前端**：Vue 3 + TypeScript + Vite，展示 6 个 OJ 的刷题统计 / 热力图 / 排行榜（含班级总览）/ 班级与团队 / 任务 / 比赛 / 文化 / 公告与后台管理，并承载洛谷 / QOJ / AtCoder 插件授权页。**前端不直接抓任何 OJ。**
>
> 版本记录：[CHANGELOG.md](./CHANGELOG.md)

## 界面预览

> 截图来自当前界面，数据为本地 mock（虚构人名），不含真实学生信息。

| 首页 · 1440（浅色）                                           | 首页 · 390（浅色）                                               |
| ------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![首页（1440，浅色）](./docs/screenshots/home-light-1440.png) | ![首页（手机 390，浅色）](./docs/screenshots/home-light-390.png) |

| 排行榜 · 1440                                             | 排行榜 · 390                                                 |
| --------------------------------------------------------- | ------------------------------------------------------------ |
| ![排行榜（1440）](./docs/screenshots/rank-light-1440.png) | ![排行榜（手机 390）](./docs/screenshots/rank-light-390.png) |

| 首页 · 1440（深色）                                    | 首页 · 1440（酱菜红）                                    |
| ------------------------------------------------------ | -------------------------------------------------------- |
| ![深色主题首页](./docs/screenshots/home-dark-1440.png) | ![酱菜红主题首页](./docs/screenshots/home-jufe-1440.png) |

## 当前状态

代码按 `app / pages / features / shared` 四层组织，接口只走生成客户端。**进度表不随仓库维护**；页面与路由以 [`src/app/router/index.ts`](./src/app/router/index.ts) 与 [`src/app/nav.ts`](./src/app/nav.ts) 为准。

后台「用户与名单」（`/dashboard/users-roster`）把用户管理、导入名单、学生名单放在同一页的三个页签；名单导入按「上传即写入 + 导入日志」工作，选择名单类型 / 来源与文件后直接导入，页面展示本次计数与历史日志，不再有预览 / 确认提交两步。旧用户管理与名单管理路径跳到对应页签。

首页「我的数据统计」六张卡默认显示 AC；生涯、今日、本年、本月、本周五张卡可逐卡切换到对应提交次数，本年、本月、本周同时切换上期提交对比，鼠标悬停、键盘聚焦或触屏轻点即可切换；「累计通过题」始终显示通过题数。可切换的五张卡右上角带 AC / 提交双面指示器，悬停只改变卡片边框色，切换不改变卡片尺寸与位置。

排行榜页（`/rank`）分「排行榜」与「班级总览」两个页签；班级总览对登录用户公开只读，展示班级列表、班级统计与班内榜，旧 `/coach/overview` 跳到 `/rank?tab=classes`。排行榜的「我的排名」置顶条显示当前登录者在这份榜单中的名次、头像姓名、已解决题数与本周期成绩，翻页时保留；当前页有本人行时可点「定位到我」定位并短暂高亮本人行。表格内本人所在行高亮并在姓名旁标「我」；桌面为 56px 行高表格（前三名奖牌色名次、已解决题数下方带题数条），手机（≤640）改为两行列表。教师、未上榜或不在所选范围的用户不显示置顶条。

首页已加载过的列表在返回或后台刷新时保留当前内容与空态，上次结果为空也不会先闪加载骨架；首页统计卡与排行榜首次加载时显示与最终布局同形的延迟骨架，减少数据到达时的页面跳动。系统开启「减少动态」后，页面转圈、骨架与进度动画、抽屉与弹层过渡改为静态或即时反馈。

作业/任务详情的成员进度表支持按班级筛选、完成度排序与选中班级统计；学号只向助教、教师、管理员显示。

个人资料页（`/me/profile`）用户名可自行修改、姓名只读、不显示邮箱；他人资料页的班级空值显示“暂无信息”，团队归属显示队名 / 角色 / 加入时间。

用户主页 `/users/:id` 为身份头（头像、姓名、`@username`、角色/状态、行政班与选课班、加入时间，学号仅本人或 staff 可见）+ OJ 账号卡 + 刷题总览、热力图、班级统计与团队。OJ 账号卡列出当前可跳转的六平台账号（服务端绑定的 Codeforces、牛客、力扣，以及生效插件授权记录的洛谷、QOJ、AtCoder 账号），点击在新窗口打开对应平台用户页；未绑定、用户名无法构成有效链接、授权待领取 / 过期 / 撤销或未记录账号时不显示，空卡显示「暂无公开的 OJ 账号」，本人非教师可去「管理 OJ 账号」。排行榜、班级总览班内榜、班级详情成员榜、团队成员表、入队申请审批表、首页全站排行、任务成员进度表与后台用户管理表的人员头像都可进入成员主页（首页排行缺少用户标识时回退排行榜）；团队成员表不再单列「主页」文字链接。后台「操作日志」把动作、目标类型与常见详情键显示为中文（原始动作码、目标类型码与完整 ID 保留在提示与详情中，未知值原样回退），操作者可按姓名或用户名筛选（保留旧 `actor_id` 精确过滤），`user` 目标主显后端解析的姓名；同步作业页支持按姓名或用户名筛选，列表与详情显示真实姓名和用户名，UUID 仅作技术标识，翻页沿后端 `next` 链接并保留当前筛选，失败原因显示中文并在旁边保留原始机器码；任务创建者、系统配置最后修改者也显示后端解析的姓名。「运维与系统」仅在接口返回非空的 `sources` 时显示上游数据源新鲜度。

内容管理「周报与月报」（`/content/reports`，管理员、助教和教师可见）可按需生成周报 / 月报：从侧栏「内容管理」进入，后台首页的「本周周报」「本月月报」直达，旧 `/dashboard/reports` 自动跳到新地址并保留周期与日期；页内可切换周报 / 月报、上一期 / 下一期 / 回到本期与按日期定位。报告按上海时区的自然周 / 自然月汇总现有数据，按板块通用展示指标、计数条、每日活跃趋势与表格（周报 30 个、月报 31 个板块，只展示学生训练相关段落；行政班表现与选课班表现各自成节，均只列班级、活跃率、去重 AC 题次；导出作业、操作日志分布与上游数据源新鲜度不在报告中出现，相关后台功能仍保留），每块附一句随数据状态生成的点评（必填非空的唯一展示文案来自接口 `comment`；旧 `note`（恒 `null`）/ `notes`（恒 `[]`）是 deprecated 兼容空占位，不读取、不展示），空板块也有空态说明；数字、占比、上期与变化由后端统一计算，表格超过 20 行可展开全部；已有报告刷新时保留旧内容并提示正在更新。成员一览只列周期榜上榜前 10（保留姓名），名次变化只列上升与新上榜 Top 10，零活跃名单只列最久未提交前 10（学号、行政班、最近一次提交；学号为空显示「—」，不出现姓名）；学号只在零活跃名单这一处出现，其余报告段落不含学号。页头「导出 PDF」通过浏览器打印另存为 PDF：A4 纵向白底，包含全部板块、全部表格行、每日活跃趋势的数据表与每段点评，并带页眉与页码（自绘页眉页码需 Chrome/Edge 131+，其他浏览器保留完整正文）。打印的每日活跃趋势柱图使用固定网格：柱宽为轨道 60% 且居中、轨道上限 10mm、浅底中深灰柱，数值 / 轨道 / 标签行对齐；密排时柱顶数值 6pt、四位及以上数字隐藏，x 轴日期改用稀疏打印锚点（首尾必显），精确值始终由每日数据表兜底。

比赛页（`/contests`）顶部切换「比赛记录 / 比赛日历」：比赛记录默认展示全站比赛，可按名称搜索、按平台与时间范围筛选，并切换「全部比赛 / 我参加的」；比赛卡片展示平台、起止时间、题数、站内详情与外部 OJ 入口，参加过的比赛显示个人名次与 AC（平台不提供时显示「—」）。比赛日历支持平台与阶段筛选，卡片展示起止时间与时长。旧 `?tab=joined|all|calendar` 链接继续落到对应状态。比赛列表与赛历由后端按快照排序展示：未结束的比赛（未开始与进行中）在前、按开始时间正序，已结束的比赛在后、按开始时间倒序；同一时间的顺序稳定。翻页沿用打开第一页时的快照，翻页途中比赛开赛或结束不会跳桶、不会重复或遗漏。

浏览器插件平台为洛谷、QOJ、AtCoder（`LUOGU` / `QOJ` / `ATCODER`）：`/userscript` 插件安装说明页与 `/plugin/authorize` 授权页均按同一平台目录展示；授权页平台下拉可选 AtCoder，opener 白名单包含 `atcoder.jp`；授权生效后可同步，过期或撤销后立即失效。`/me/oj` 只消费统一 OJ 同步总览：六平台按同一行骨架展示渠道（服务端抓取 / 插件同步）、绑定状态、账号或授权摘要、同步摘要与后端计算的操作（同步状态 / 换绑 / 绑定 / 管理授权 / 如何绑定 / 解绑）。AtCoder 纯插件授权与洛谷历史账号加授权走同一骨架；过期、撤销与仅剩历史账号如实标为不可用，纯插件未绑定行只给插件绑定引导、不出现账号绑定表单；「管理授权」弹层与 `/plugin/authorize` 共用同一授权详情与撤销确认，`/me/oj` 不再显示第二张授权表。解绑统一按平台执行，二次确认写明将删除的提交数与插件授权失效后果。当前公开脚本版本 **0.4.5**（`packages/userscript/package.json` 单一来源，`public/userscript/` 产物同步），支持三平台：同步开始时上报当前登录的 OJ 账号（`account`）供主页展示；QOJ 按语义锚点兼容新旧提交页模板与空页、解码并校验用户名和请求 URL；会话终态或过期重放时脚本自动清旧 `request_id` 换新并最多重开一次，401 也清旧 id；AtCoder 从官方用户历史页发现参赛场次并逐场读取提交页、按逻辑页上报。脚本版本、权限红线与测试口径见 [`packages/userscript/README.md`](./packages/userscript/README.md)。

## 技术栈

- **Vue 3.5**（`<script setup lang="ts">`）+ **TypeScript 5.9** + **Vite 8**
- **Pinia**（登录态 / 主题）+ **vue-router**（history + 守卫）
- **openapi-fetch**（生成客户端）+ feature composable（`use<X>.ts`：`ref`/`computed` 持有服务端状态，游标分页与轮询手写在 composable 里）；**当前没有 vue-query**
- **openapi-typescript** 生成类型（`src/api/gen/types.ts`，禁止手改）
- ECharts + vue-echarts；Markdown 用 `marked` + `DOMPurify`
- **CSS 变量与组件样式**；三主题：白天 / 夜间 / 酱菜红；图标用 `@lucide/vue`，西文与数字用自托管 Inter，中文回落系统字体
- **Node 22.12+**（`engines >=22.12 <23`，`.nvmrc` = 22.23.5，`packageManager` = npm 10.9.9）
- 运行期依赖全部声明在 `dependencies`（含 `openapi-fetch`、`@lucide/vue`、`@fontsource-variable/inter`；全仓没有 vue-query）；`npm audit --omit=dev --audit-level=high` 是 CI 门禁

## 目录

| 目录                   | 放什么                                                                                                                                                                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/app/`             | 入口与壳：`router/index.ts`（路由 + 守卫）、`nav.ts`、`layout/`、`ErrorBoundary.vue`                                                                                                                                                        |
| `src/pages/`           | 路由级页面（按目录懒加载；只做编排，不写 HTTP）                                                                                                                                                                                             |
| `src/features/`        | 16 个域：auth / home / users / team / oj / stats / rank / contest / task / culture / content / exports / admin-*（拆为 `admin-classes` / `admin-ops` / `admin-roster` / `admin-users`）；`org` 能力在 `users` / `admin-classes`（收口过渡） |
| `src/shared/`          | `api/`（openapi-fetch client + problem/CSRF/401）、`stores/`、`ui/`（AppButton / 五态）、`utils/`                                                                                                                                           |
| `src/api/gen/`         | openapi-typescript 生成类型（禁止手改）                                                                                                                                                                                                     |
| `src/assets/css/`      | `theme.css`（唯一调色板）、`design-system.css`（公共类 / 断点）、`rank-self.css`（排行榜工具栏、我的排名置顶条、表格与手机两行列表）、`motion-stability.css`（减少动态与加载动效兜底）；`table.css` / `navagation.css` 为遗留文件，不再引入 |
| `packages/userscript/` | 洛谷 / QOJ / AtCoder 油猴脚本源码、构建与模拟（独立 package；当前 0.4.5）                                                                                                                                                                   |
| `e2e/`                 | Playwright：真栈链路 + `visual/` 视觉 / a11y                                                                                                                                                                                                |
| `deploy/`              | 前端部署脚本                                                                                                                                                                                                                                |
| `docs/screenshots/`    | README 预览截图（不参与打包）                                                                                                                                                                                                               |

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
- 油猴脚本随版本构建，静态发布到 `/userscript/`（`packages/userscript/build.mjs --release`，需 bump 版本）；当前版本 0.4.5，产物含洛谷 / QOJ / AtCoder 三平台 `@match` 与 `@connect`，并在同步开始时上报当前登录的 OJ 账号供主页展示。
- 部署细节见 [DEPLOYMENT.md](./DEPLOYMENT.md)。

## 其他文档

- 开发者 / AI 必读：[AGENTS.md](./AGENTS.md)
- 视觉与布局规范：[DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
- 前端部署速览：[DEPLOYMENT.md](./DEPLOYMENT.md)
- 历史版本变更：[CHANGELOG.md](./CHANGELOG.md)

## 开源协议与致谢

本项目采用 **MIT License** 开源（详见 [LICENSE](./LICENSE)，完整保留原始版权行 `Copyright (c) 2020 go-kratos`）。

### 上游来源

- 前端改自 [WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（MIT）。
- 配套后端改自 [WUSTACM/WUST-Algo-tracker](https://github.com/WUSTACM/WUST-Algo-tracker)。

### 主要依赖

Vue 3、vue-router、Pinia、Vite、TypeScript、ECharts + vue-echarts、`openapi-fetch` / `openapi-typescript`、marked、DOMPurify、Vitest、Playwright、MSW、esbuild（userscript 构建）等；精确版本见 [package.json](./package.json) / `package-lock.json`，各依赖 SPDX 协议以包自带 `LICENSE` 为准。
