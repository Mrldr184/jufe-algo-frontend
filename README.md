# JUXFE Algo Frontend

[![Frontend CI](https://github.com/Mrldr184/juxfe-algo-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/Mrldr184/juxfe-algo-frontend/actions/workflows/ci.yml)
[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

> **校队算法训练数据平台（JUXFE Algo / 枫零社）前端**：基于 Vue 3 + TypeScript + Vite，提供训练热力图、
> 多平台统计明细、比赛逐题矩阵、成就与训练周报、团队看板、站内私信与后台运维面板。
>
> 后端仓库：[juxfe-algo-backend](https://github.com/Mrldr184/juxfe-algo-backend) ｜ 版本变更：[CHANGELOG.md](./CHANGELOG.md)

## 功能概览

- **全站登录态**：HttpOnly Cookie 会话（`juxfe_sid`），路由守卫读取 `/auth/me` 恢复登录态，401 统一回登录页；前端不保存任何令牌。
- **首页训练看板**：总 AC / 今日 / 本周 / 本月 / 全年统计与平台拆分、按上海自然日的热力图、训练周报与成就徽章。
- **个人资料**：5 大 OJ（CodeForces / AtCoder / NowCoder / LuoGu / QOJ）绑定与同步状态、平台明细（AC 题列表 / 提交记录 / 抓取审计）、训练画像。
- **数据统计与排名**：周期统计、单请求批量用户/团队排行榜、提交趋势图与统一统计口径说明。
- **比赛**：比赛列表、比赛详情与逐题矩阵（含官方排名合并与移动端适配）。
- **团队与消息**：团队看板、邀请处理、站内私信、系统消息与教练/管理员群发。
- **后台管理**：用户 / 角色 / 分组、统计缓存状态与清理、抓取任务与抓取审计、操作日志、服务状态。

## 技术栈

Vue 3（`<script setup>` + TypeScript 5.9）· Vite · Pinia · Vue Router · Axios · ECharts + vue-echarts · DOMPurify · 纯 CSS 主题变量（无 UI 组件库、无预处理器）

## 快速开始

### 环境要求

- Node.js `^20.19.0 || >=22.12.0`
- 可选：本地运行后端 `juxfe-algo`（`http://127.0.0.1:8000`，见后端 `deploy/QUICKSTART.md`）

### 本地开发

```bash
npm ci          # CI 环境用 ci，不要用 install 生成与 lockfile 不一致的依赖树
npm run dev     # 开发服务器 http://127.0.0.1:3000
```

`vite.config.ts` 已把 `/api/*` 代理到 `http://127.0.0.1:8000` 并改写为 `/v1/*`。
浏览器只与同源 `/api` 通信，开发态 HttpOnly Cookie 会话可直接生效。

### 常用脚本

| 命令                   | 说明                                        |
| ---------------------- | ------------------------------------------- |
| `npm run dev`          | 开发服务器（端口与代理见 `vite.config.ts`） |
| `npm run build`        | 类型检查 + 生产构建（输出 `dist/`）         |
| `npm run test`         | Vitest 单元测试                             |
| `npm run lint`         | ESLint                                      |
| `npm run format:check` | Prettier 只检查（CI 会跑）                  |
| `npm run preview`      | 预览构建产物                                |

## 部署与反向代理约定

前端由 Nginx 直接托管 `dist/`，API 请求按前缀反代到单进程后端 `127.0.0.1:8000`：

| 前端路径       | 后端路径      | 说明                                  |
| -------------- | ------------- | ------------------------------------- |
| `/api/user/*`  | `/v1/user/*`  | 认证与会话、资料、角色、团队、私信    |
| `/api/core/*`  | `/v1/core/*`  | 抓取、提交、统计、比赛、公告          |
| `/api/agent/*` | `/v1/agent/*` | 可选 AI 总结（后端 `ENABLE_AGENT=1`） |

- 站点、限流与安全头模板位于 `deploy/nginx/`，由发布脚本渲染；不要手工修改服务器上的 `/etc/nginx`。
- `deploy/.env` 关键变量：`DOMAIN`、`NGINX_PORT`（未启用 HTTPS 时的兜底端口）、`API_UPSTREAM`（默认 `127.0.0.1:8000`）、`ACME_WEBROOT`、`SSL_CERT_PATH`、`SSL_KEY_PATH`。
- 正式发布由后端仓库 `deploy/scripts/deploy-release.sh` 统一调度（备份 → 构建 → 部署 → 401 探针 → 失败自动回滚）。

```bash
cd /opt/wust-algo/frontend
cp deploy/.env.example deploy/.env
nano deploy/.env
bash deploy/scripts/deploy-frontend.sh
```

## 目录结构与设计规范

| 目录              | 职责                                                 |
| ----------------- | ---------------------------------------------------- |
| `src/views/`      | 页面级组件（一路由一文件，`Dashboard/` 为后台页）    |
| `src/components/` | 可复用组件；`components/ui/` 为 AppButton 等原子组件 |
| `src/stores/`     | Pinia：登录态与消息日志                              |
| `src/router/`     | 路由表与 `loginGuard` / `adminGuard` 守卫            |
| `src/utils/`      | API 封装、Toast、校验与训练规则计算                  |
| `src/assets/css/` | 主题变量、响应式字号与全局样式                       |
| `deploy/`         | Nginx 模板与前端发布脚本                             |

- UI 强制规范见 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)：按钮统一使用 `AppButton`、颜色用主题变量、保持现有外观与布局不变。
- 协作者与 AI 开发规范见 [AGENTS.md](./AGENTS.md)；发布与分支约定以该文件为准。

## 相关文档

- 设计系统与 UI 强制规范：[DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
- 协作者与 AI 开发规范：[AGENTS.md](./AGENTS.md)
- 变更日志：[CHANGELOG.md](./CHANGELOG.md)

## 开源协议与致谢

本项目以 **MIT License** 开源（见 [LICENSE](./LICENSE)，原始版权行 `Copyright (c) 2020 go-kratos` 完整保留）。

### 上游溯源

- 前端基于 [WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend) 二次开发，上游源自 **CWXU-Algo** 前端工程。
- 配套后端基于 [WUSTACM/WUST-Algo-tracker](https://github.com/WUSTACM/WUST-Algo-tracker) 二次开发。

### 第三方依赖与许可证（SPDX，与 `package.json` 同步）

| 项目 / 组件                                                                                                                                    | 用途                                  | 许可证（SPDX）          |
| ---------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------- |
| [WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（源自 CWXU-Algo）                                                  | 上游基础前端工程                      | MIT（见 `LICENSE`）     |
| [vuejs/core](https://github.com/vuejs/core)（Vue 3）                                                                                           | 视图框架                              | `MIT`                   |
| [vuejs/vue-router](https://github.com/vuejs/vue-router)                                                                                        | 单页路由与登录守卫                    | `MIT`                   |
| [vuejs/pinia](https://github.com/vuejs/pinia)                                                                                                  | 状态管理                              | `MIT`                   |
| [vitejs/vite](https://github.com/vitejs/vite)                                                                                                  | 开发服务器与生产构建                  | `MIT`                   |
| [axios/axios](https://github.com/axios/axios)                                                                                                  | HTTP 客户端（Cookie 凭证与 401 拦截） | `MIT`                   |
| [apache/echarts](https://github.com/apache/echarts)                                                                                            | 统计趋势图与数据可视化                | `Apache-2.0`            |
| [ecomfe/vue-echarts](https://github.com/ecomfe/vue-echarts)                                                                                    | ECharts 的 Vue 组件封装               | `MIT`                   |
| [cure53/DOMPurify](https://github.com/cure53/DOMPurify)                                                                                        | 公告富文本二次 XSS 防护               | `MPL-2.0 OR Apache-2.0` |
| [brix/crypto-js](https://github.com/brix/crypto-js)                                                                                            | 登录 / 改密前 SHA-256 摘要            | `MIT`                   |
| [FortAwesome/vue-fontawesome](https://github.com/FortAwesome/vue-fontawesome)                                                                  | 图标组件                              | `MIT`                   |
| [FortAwesome/Font-Awesome](https://github.com/FortAwesome/Font-Awesome)（free-solid-svg-icons）                                                | 图标资源                              | `(CC-BY-4.0 AND MIT)`   |
| [fontsource/jetbrains-mono](https://github.com/fontsource/fontsource)                                                                          | 等宽字体                              | `OFL-1.1`               |
| [Maple Font](https://github.com/subframe7536/maple-font)（maple-mono-cn）                                                                      | 中文等宽字体                          | `MIT`                   |
| [prettier](https://github.com/prettier/prettier) · [ESLint](https://github.com/eslint/eslint) · [Vitest](https://github.com/vitest-dev/vitest) | 开发期格式化 / 检查 / 测试            | `MIT`                   |

### 致谢

- 感谢 WUSTACM 与 CWXU-Algo 开源社区提供的原始前端工程。
- 项目隶属关系与学校全称以负责人确认为准，此处使用通用表述「校队算法训练数据平台」。

> 视觉风格由 `src/assets/css/theme.css` 的四套主题变量与 `DESIGN_SYSTEM.md` 统一约束，不引入任何 UI 组件库。
