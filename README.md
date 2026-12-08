# JUFE Algo Frontend

<p align="center"><img src="./public/jufe-logo-banner.png" alt="JUFE Algo" width="240" /></p>

[![Frontend CI](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml)
[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

> **校队算法训练数据平台（JUFE Algo / 枫零社）前端**：用 Vue 3 + TypeScript + Vite 写的网页端，提供刷题热力图、6 大 OJ 统计明细、比赛逐题矩阵、成就与周报、团队看板、教练全组状态、站内私信和后台管理面板；内置白天 / 夜间 / 酱菜红三套主题。
>
> 后端仓库：[jufe-algo-backend](https://github.com/Mrldr184/jufe-algo-backend) ｜ 版本记录：[CHANGELOG.md](./CHANGELOG.md)

## 界面预览

> 以下截图来自 v11 基线，数据为本地 mock（虚构人名），不含真实学生信息。

| 首页 · 1440                                           | 首页 · 390                                               |
| ----------------------------------------------------- | -------------------------------------------------------- |
| ![首页（1440）](./docs/screenshots/v11-home-1440.png) | ![首页（手机 390）](./docs/screenshots/v11-home-390.png) |

| 我的资料                                             | 比赛详情                                                    | 全组状态                                                    |
| ---------------------------------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------- |
| ![我的资料](./docs/screenshots/v11-profile-1440.png) | ![比赛详情](./docs/screenshots/v11-contest-detail-1440.png) | ![全组状态](./docs/screenshots/v11-coach-overview-1440.png) |

![酱菜红主题首页](./docs/screenshots/v11-jufe-1440.png)

## 网页里都有哪些功能

- **登录后才能看**：走 HttpOnly Cookie 会话（`jufe_sid`），打开网页先问后端 `/auth/me` 确认登录态，接口返回 401 自动回登录页；前端不存任何令牌。
- **首页训练看板**：v11 新壳（顶部公告条 + 左侧分组导航 + 顶栏「去刷题」）；战报条按今日 / 本周 / 本月 / 本年 / 生涯切换 AC / 提交 / AC 率，按北京时间自然日绘制年度热力图，三列展示近期比赛、最近提交（含 WA 等非 AC 结果）与排行榜 / 平台明细。
- **个人资料与 OJ 绑定**：左侧分组导航 + 右侧内容，OJ 绑定为 6 行列表（色点 / 平台 / 用户名 / AC / 上次同步 / 状态 / 操作），行内换绑与解绑；安全 / 偏好 / 隐私折叠成一张卡。绑定 CodeForces、AtCoder、NowCoder、LuoGu、QOJ、LeetCode（力扣中国站）六个平台，查看同步状态、过题明细、最近提交和抓取审计说明。力扣仅支持中国站、走服务端公开免登接口（生涯汇总 + 最近 30 条全状态提交）；洛谷 / QOJ 的浏览器同步插件在阶段 2 才上线，阶段 1 只提供绑定与洛谷用户名转数字 UID 的解析提示。
- **数据统计与排行榜**：个人与团队批量排行榜、周期趋势图，所有口径说明一目了然。
- **比赛与比赛详情**：列表支持全部 / 即将开始 / 已结束 / 我参加的筛选与相对时间（即将开始正序在前、已结束倒序在后）；详情页展示标题区 + 倒计时 + 站内榜（空 / 错 / 数据三态）+ 我的参赛记录，并做好手机端适配。
- **团队与消息**：团队看板、入队邀请处理、同学私信、系统消息和教练/管理员群发。
- **教练全组状态**：教练 / 管理员登录默认进入 `/coach/overview`，汇总条（成员 / 合计 AC / 合计提交 / 需关注）+ 成员表（生涯 AC / 提交、AC 率、本周 AC、最后提交、状态），支持「需关注优先」与「AC 降序」；学生侧不显示入口。
- **管理后台**：用户/角色/分组管理、缓存状态与清理、抓取任务和日志审计、系统运行状态。

## 技术栈

Vue 3（`<script setup lang="ts">` + TypeScript 5.9）· Vite · Pinia · Vue Router · Axios · ECharts + vue-echarts · DOMPurify · 纯 CSS 主题变量（白天 / 夜间 / 酱菜红三套主题，不引入第三方 UI 组件库和 CSS 预处理器）

## 快速跑起来

### 环境要求

- Node.js **22.12+**（`engines` = `>=22.12 <23`；仓库已带 `.nvmrc` = 22.23.5；npm 用 `packageManager` 指定的 10.9.9）；本机可用 `.tmp/w0-smoke/node22`（v22.23.5）
- 如果要联调真实接口，先在本地把后端 `jufe-algo` 跑在 `http://127.0.0.1:8000`（见后端仓库 `deploy/QUICKSTART.md`）

### 本地开发

```bash
npm ci          # 严格按 lockfile 装依赖，别随手用 npm install 改依赖树
npm run dev     # 启动开发服务 http://127.0.0.1:3000
```

`vite.config.ts` 已经把 `/api/*` 自动代理到 `http://127.0.0.1:8000` 并改写成 `/v1/*`。浏览器只访问同源的 `/api`，本地开发时 Cookie 登录态直接能用。

### 常用命令

| 命令                   | 干嘛的                                          |
| ---------------------- | ----------------------------------------------- |
| `npm run dev`          | 起本地开发服务（端口与代理见 `vite.config.ts`） |
| `npm run build`        | 类型检查 + 打包生产文件到 `dist/`               |
| `npm run test`         | 跑 Vitest 单元测试                              |
| `npm run lint`         | 跑 ESLint 检查                                  |
| `npm run format:check` | 查 Prettier 代码格式（CI 必跑）                 |
| `npm run preview`      | 本地预览打包好的 `dist/`                        |

## 上线部署和接口代理

线上由 Nginx 直接托管打包好的 `dist/`，把接口请求按前缀转给单进程后端 `127.0.0.1:8000`：

| 浏览器请求路径 | 转给后端的路径 | 对应模块                                |
| -------------- | -------------- | --------------------------------------- |
| `/api/user/*`  | `/v1/user/*`   | 登录会话、资料、角色、团队、私信        |
| `/api/core/*`  | `/v1/core/*`   | OJ 抓取、提交、统计、比赛、公告         |
| `/api/agent/*` | `/v1/agent/*`  | 可选 AI 总结（后端开 `ENABLE_AGENT=1`） |

- Nginx 的站点、限流和安全头模板都在 `deploy/nginx/`，由脚本渲染生效，**不要上服务器手改 `/etc/nginx`**。
- 首次单独部署前端：

```bash
cd /opt/wust-algo/frontend
cp deploy/.env.example deploy/.env
nano deploy/.env      # 填好 DOMAIN；开 HTTPS 时填 SSL_CERT_PATH 和 SSL_KEY_PATH
bash deploy/scripts/deploy-frontend.sh
```

- 以后日常发版，统一去后端目录跑 `deploy/scripts/deploy-release.sh`（自动备份、前后端一起构建、探活失败自动回滚）。

## 代码目录与界面规矩

| 目录                | 放什么                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------- |
| `src/views/`        | 各个页面（一个路由一个文件，`Dashboard/` 是管理后台）                                   |
| `src/components/`   | 公共组件（`components/ui/` 是 `AppButton` 等基础组件，`components/states/` 是五态组件） |
| `src/stores/`       | Pinia 状态：登录态和消息日志                                                            |
| `src/router/`       | 路由表与登录/管理员/教练守卫                                                            |
| `src/utils/`        | 接口请求封装、Toast、口径计算和工具函数                                                 |
| `src/assets/css/`   | 三套主题 token（`theme.css`）、设计系统（`design-system.css`）与历史字号                |
| `deploy/`           | Nginx 模板和前端部署脚本                                                                |
| `docs/screenshots/` | README 界面预览截图（本地 mock 数据，不参与打包）                                       |

- **界面外观规范**：视觉与布局以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）为准；按钮一律用 `AppButton`，颜色一律用主题 CSS 变量，不引入第三方 UI 组件库。本轮换皮验收前，原「保持现有页面风格不变」红线暂停（恢复条件见 [AGENTS.md](./AGENTS.md) 与 [CHANGELOG.md](./CHANGELOG.md) 的 TODO）。
- 开发者与 AI 协作约定见 [AGENTS.md](./AGENTS.md)。

## 其他文档去哪看

- 设计系统与界面规范：[DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
- 开发者与 AI 必读：[AGENTS.md](./AGENTS.md)
- 前端部署速览：[DEPLOYMENT.md](./DEPLOYMENT.md)
- 历史版本变更：[CHANGELOG.md](./CHANGELOG.md)

## 开源协议与致谢

本项目采用 **MIT License** 开源（详见 [LICENSE](./LICENSE)，完整保留原始版权行 `Copyright (c) 2020 go-kratos`）。

### 上游来源

- 前端改自 [WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（MIT）。
- 配套后端改自 [WUSTACM/WUST-Algo-tracker](https://github.com/WUSTACM/WUST-Algo-tracker)。

### 用到的主要开源组件（与 `package.json` 一致）

| 项目 / 组件                                                                                                                                    | 拿来干嘛的                     | 许可证（SPDX）          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------- |
| [WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)                                                                    | 上游基础前端工程               | MIT（见 `LICENSE`）     |
| [vuejs/core](https://github.com/vuejs/core)（Vue 3）                                                                                           | 前端框架                       | `MIT`                   |
| [vuejs/vue-router](https://github.com/vuejs/vue-router)                                                                                        | 单页路由与权限守卫             | `MIT`                   |
| [vuejs/pinia](https://github.com/vuejs/pinia)                                                                                                  | 状态管理                       | `MIT`                   |
| [vitejs/vite](https://github.com/vitejs/vite)                                                                                                  | 开发服务与生产打包             | `MIT`                   |
| [axios/axios](https://github.com/axios/axios)                                                                                                  | 发接口请求与 401 拦截          | `MIT`                   |
| [apache/echarts](https://github.com/apache/echarts)                                                                                            | 统计趋势图和数据可视化         | `Apache-2.0`            |
| [ecomfe/vue-echarts](https://github.com/ecomfe/vue-echarts)                                                                                    | ECharts 的 Vue 封装            | `MIT`                   |
| [cure53/DOMPurify](https://github.com/cure53/DOMPurify)                                                                                        | 公告富文本二次防 XSS 清洗      | `MPL-2.0 OR Apache-2.0` |
| [brix/crypto-js](https://github.com/brix/crypto-js)                                                                                            | 登录和改密码前的 SHA-256 摘要  | `MIT`                   |
| [FortAwesome/vue-fontawesome](https://github.com/FortAwesome/vue-fontawesome)                                                                  | 图标组件                       | `MIT`                   |
| [FortAwesome/Font-Awesome](https://github.com/FortAwesome/Font-Awesome)（free-solid-svg-icons）                                                | 图标资源                       | `(CC-BY-4.0 AND MIT)`   |
| [fontsource/jetbrains-mono](https://github.com/fontsource/fontsource)                                                                          | 英文等宽字体                   | `OFL-1.1`               |
| [Maple Font](https://github.com/subframe7536/maple-font)（maple-mono-cn）                                                                      | 中文等宽字体                   | `MIT`                   |
| [prettier](https://github.com/prettier/prettier) · [ESLint](https://github.com/eslint/eslint) · [Vitest](https://github.com/vitest-dev/vitest) | 代码格式化、语法检查与单元测试 | `MIT`                   |

### 特别感谢

- 感谢 WUSTACM 开源社区提供的原始前端工程。
