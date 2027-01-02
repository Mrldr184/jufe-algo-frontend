# JUFE Algo Frontend

<p align="center"><img src="./public/jufe-logo-banner.png" alt="JUFE Algo" width="200" /></p>

[![Frontend CI](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml/badge.svg)](https://github.com/Mrldr184/jufe-algo-frontend/actions/workflows/ci.yml)
[![Vue 3](https://img.shields.io/badge/Vue-3-4FC08D?logo=vue.js&logoColor=white)](https://vuejs.org/) [![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](./LICENSE)

枫零社算法训练数据平台的前端（Vue 3 + TypeScript + Vite）。学生绑定 OJ 账号后查看刷题统计、热力图、排行榜、班级与团队、任务、比赛与后台管理；前端不抓任何 OJ，数据全部来自后端接口。

后端仓库：[Mrldr184/jufe-algo-backend](https://github.com/Mrldr184/jufe-algo-backend)（Go + PostgreSQL）。

## 看界面

本地 `npm ci && npm run dev` 后打开 <http://127.0.0.1:3000>（需后端在 `127.0.0.1:8000`）。

- 视觉基线与验收口径：[DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)。

## 启动与验证

```bash
npm ci
npm run dev          # :3000，/api 原样代理到 :8000
npm run lint && npm run type-check && npm run test && npm run build
npm run gen:api      # 后端契约变更后重生成 src/api/gen/types.ts
```

Node 22.12+（`.nvmrc` = 22.23.5，npm 10.9.9）。`src/api/gen/types.ts` 是生成物，禁止手改。

## 代码在哪

| 路径                   | 放什么                                            |
| ---------------------- | ------------------------------------------------- |
| `src/app/`             | 路由（`router/index.ts`）、菜单（`nav.ts`）、布局 |
| `src/pages/`           | 路由级页面，只做编排                              |
| `src/features/`        | 领域逻辑与请求（`api.ts` / `use<X>.ts`）          |
| `src/shared/`          | 接口客户端、store、通用 UI                        |
| `packages/userscript/` | 洛谷 / QOJ / AtCoder 油猴脚本                     |
| `e2e/`                 | Playwright 真栈与视觉用例                         |

页面与路由以 `src/app/router/index.ts` 与 `src/app/nav.ts` 为准，本文不列功能清单。

## 其他文档

- [AGENTS.md](./AGENTS.md) — 改代码前必读：数据层、路由权限、UI 硬规则、提交与测试
- [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) — 主题、字体图标、关键组件、验收底线
- [DEPLOYMENT.md](./DEPLOYMENT.md) — 前端产物怎么发
- [CHANGELOG.md](./CHANGELOG.md) — 面向使用者的版本变化
- [packages/userscript/README.md](./packages/userscript/README.md) — 插件版本、权限红线与测试

## 协议与来源

MIT（[LICENSE](./LICENSE)）。改自 [WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)，配套后端改自 [WUSTACM/WUST-Algo-tracker](https://github.com/WUSTACM/WUST-Algo-tracker)；依赖版本见 [package.json](./package.json)。
