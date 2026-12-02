# JUXFE Algo Frontend — Agent Guide

本文件是本仓库对 AI 助手的**唯一权威说明**。动代码前先读完本文；
其他文档的职责见文末「文档地图」，不要在别处重复维护同类信息。

## 项目概览

校队算法训练数据平台（JUXFE Algo / 枫零社）前端。展示 OJ 绑定与同步状态、刷题统计与热力图、排名、
团队、消息、比赛与后台管理。数据全部来自后端，前端不直接抓取任何 OJ。

- 上游：[WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（MIT，源自 CWXU-Algo）
- 后端仓库：[Mrldr184/juxfe-algo-backend](https://github.com/Mrldr184/juxfe-algo-backend)
- 支持平台：CodeForces、NowCoder、LuoGu、AtCoder、QOJ
- **不支持 LeetCode（力扣）**，绑定入口在界面中已注释掉

## 技术栈

Vue 3（`<script setup lang="ts">`）· TypeScript 5.9 · Vite · Pinia · Vue Router ·
Axios · ECharts + vue-echarts · DOMPurify · 纯 CSS 自定义属性（无 Tailwind / 预处理器 / 组件库）
Node `^20.19.0 || >=22.12.0`

## 常用命令

```bash
npm ci               # 安装依赖（CI 用 ci，不要用 install）
npm run dev          # 开发服务器（接口代理见 vite.config.ts）
npm run build        # 类型检查 + 生产构建（并行）
npm run build-only   # 仅构建，跳过类型检查
npm run type-check   # vue-tsc --build
npm run lint         # ESLint
npm run format       # Prettier 写入
npm run format:check # Prettier 只检查（CI 会跑）
npm run test         # Vitest
npm run preview      # 预览构建产物
```

CI（`.github/workflows/ci.yml`）会执行：gitleaks 扫描 → `npm ci` →
`npm audit --omit=dev --audit-level=high` → shellcheck → 文档门禁
（`.github/scripts/check-docs.sh`）→ `npm run lint` → `npm run format:check` →
`npm run test` → `npm run build` → 上传 dist。

## 目录结构

```text
src/
├── views/         # 页面级组件（一路由一文件），Dashboard/ 为后台页，Contest/Problem 为详情页
├── components/    # 可复用组件（热力图、排名、图表等）
│   └── ui/        # 统一 UI 原子组件（AppButton 等）
├── stores/        # Pinia：useUserStore（登录态）、useBotLogStore
├── router/        # 路由与守卫
├── utils/         # API 封装（api.ts/http.ts）、业务规则（verdict/date/trainingStatus 等）、Toast、校验
├── assets/css/    # 主题变量、字号、全局样式
└── sql/           # 不入构建的辅助 SQL
deploy/            # 部署脚本与 nginx 模板
.github/scripts/   # 文档防回潮门禁
```

## 架构要点

### API 层与错误脱敏

- 所有接口集中在 `src/utils/api.ts` 的 `API` 类中，按命名空间静态分组：
  `API.user.auth.*`、`API.user.profile.*`、`API.user.group.*`、`API.core.*`、`API.agent.*`。
- 统一 HTTP 客户端在 `src/utils/http.ts`：`axios.create({ timeout: 15000, withCredentials: true })`；
  所有请求自动携带同源会话 Cookie，**不要手写 Authorization 头、不要把任何令牌写入浏览器存储**。
- 统一返回 `stdResponse<T>`（`{ message, success, data }`）。错误展示必须走
  `Toast.stdResponse` 或 `normalizeApiError`：它只做脱敏后的可读文案（401 提示重新登录、
  403 权限不足、404 不存在、5xx 稍后再试），未知错误才回退业务文案。
- 错误日志只允许 `logApiError` 输出 `{ status, url, message }`，禁止打印完整 axios 对象或响应体。
- 密码在提交前先做 SHA-256（`src/utils/hash.ts`），后端存储与校验哈希值。

### 会话与 401 拦截

- 登录态为服务端 HttpOnly Cookie（`juxfe_sid`），前端不接触令牌：
  登录/登出/会话恢复统一走 `API.user.auth.login / logout / me`。
- `http.ts` 的响应拦截器对 401 统一处理：清理 `useUserStore` 会话并防抖跳转
  `/login?redirect=<当前页>`；`/api/user/auth/me`、login、register 三个路径豁免，避免死循环。
- 登录态初始化：`useUserStore().ensureInitialized()` 调用 `GET /api/user/auth/me`，
  同一时刻只允许一个探测请求（并发去重），失败不缓存失败结果，可重试。

### 路由与鉴权

- `src/router/index.ts`：路由组件全部动态 `import()` 懒加载。
- 全局守卫生效顺序：`meta.public`（仅 `/login`、`/register`）直接放行；其余页面先
  `ensureInitialized()` 恢复会话，未登录跳转 `/login?redirect=<目标页>`。
- `adminGuard`：`userStore.isAdmin`（`roleId === 1`）才可进入后台管理页；
  `coachGuard`：管理员或教练（`roleId 1/2`）可进入教练页，否则回首页。

### 状态管理

- `useUserStore`（`src/stores/user.ts`）— 登录态、`authUser`、`info`、角色判断
  （`isAdmin` = roleId 1，`isCoach` = roleId 2），方法：`ensureInitialized` /
  `refreshProfile` / `clearSession` / `logout`。
- `useBotLogStore`（`src/stores/bot-log.ts`）— 机器人消息日志。

### 样式与主题

- 主题通过 `<html data-theme>` 切换，变量定义在 `src/assets/css/theme.css`（四套主题）
- 响应式字号 `src/assets/css/fontsize.css`（6 个断点）
- 组件内使用 scoped 样式；布局为固定侧边栏 + 可滚动主区
- 断点：1024 / 860 / 640 / 480

### Toast

事件驱动：`src/utils/toast.ts` 派发 `CustomEvent`，`ToastNotification.vue` 监听渲染。

### 构建期常量

`__GIT_HASH__`、`__GIT_DATE__` 由 `vite.config.ts` 注入，用于页脚构建信息。

## UI 规范（强制）

- 新增按钮必须使用 `src/components/ui/AppButton.vue`。
- 不要新增局部 `.xxx-btn` 视觉样式；如果必须保留类名，只能用于布局，不负责颜色、字体、圆角和 hover。
- 颜色必须使用主题变量，禁止硬编码新的主题色。
- 字体必须继承全局字体，禁止局部改成 system-ui、Arial、微软雅黑等。
- hover 规则：普通/主按钮变为当前主题色；危险按钮变为 danger 红色。
- 新增页面必须检查四个主题和移动端断点，禁止整页横向溢出。
- 卡片和面板必须让内容留在卡片内：普通卡片不要固定高度，内容变多时自动撑开；超宽表格、热力图和长字段必须在卡片内部滚动或换行。
- API 错误展示必须使用 `Toast.stdResponse` 或 `normalizeApiError`，不要只写“操作失败”。
- 保持现有页面视觉外观、布局与 `DESIGN_SYSTEM.md` 完全一致；不引入组件库。

## 设计方向

JUXFE Algo 的界面应该像一个专业训练系统：清晰、克制、统一、有一点算法社区的酷感。
不要用多余色块和重复边框堆页面，也不要把每个新功能做成独立视觉风格。

## 协作与发布约定

### 1. 不在服务器上临时改脚本

服务器上的代码更新与发布只允许使用仓库自带脚本：

```bash
cd /opt/wust-algo/tracker
git pull
cd /opt/wust-algo/frontend && git pull
cd /opt/wust-algo/tracker

bash deploy/scripts/preflight.sh
bash deploy/scripts/deploy-release.sh   # 备份 → 构建 → 部署后端/前端 → 401 探针 → 失败自动回滚
```

- 前端正式发布由后端仓库的 `deploy-release.sh` 统一调度；单独发布前端可用
  `cd /opt/wust-algo/frontend && bash deploy/scripts/deploy-frontend.sh`。
- nginx 配置由 `deploy/scripts/deploy-frontend.sh` 用 `deploy/nginx/` 模板渲染：
  `/api/user/`、`/api/core/`、`/api/agent/` 统一反代到单进程后端
  `127.0.0.1:8000`（`API_UPSTREAM`）并拼 `/v1`；不要手工改 `/etc/nginx/sites-available/*`。
- `deploy/.env` 不在 git 里，也不要 `rm -rf` 仓库目录；HTTPS 启用后确认后端
  `SESSION_COOKIE_SECURE=true`，并用未登录访问 `/api/user/auth/me` 返回 401 做巡检。

### 2. 先验证，再推送

依赖升级、构建相关改动，先在本地实际验证，再 commit / push：

```bash
npm run build
npm run test
npm run format:check
npm run lint
```

CI 单次运行约 1-2 分钟，不要用它当调试器。

### 3. 走 GitHub Flow，不绕过检查

- 分支命名：`fix/xxx`、`feat/xxx`、`docs/xxx`
- 推送后开 PR，CI 全绿再 squash 合并
- **合并后必须验证分支已删除**：

  ```bash
  git ls-remote --heads origin   # 应只剩 refs/heads/main
  ```

  `gh pr merge --delete-branch` 并非总是生效，必要时手动
  `git push origin --delete <分支名>`。

- 遇到 CI 或脚手架本身的缺陷（例如镜像源不支持 `npm audit` 接口），
  修它并提 PR，而不是删除检查或加 `|| true` 糊过去

## 文档地图

| 文档                | 面向        | 内容                                          |
| ------------------- | ----------- | --------------------------------------------- |
| `AGENTS.md`（本文） | AI 助手     | 权威说明：结构、命令、鉴权、UI 规范、约定     |
| `CLAUDE.md`         | Claude Code | 仅指针，指向本文                              |
| `DESIGN_SYSTEM.md`  | 人类 + AI   | 设计系统细节与组件用法                        |
| `README.md`         | 人类        | 项目定位、功能、快速开始、部署约定、SPDX 许可 |
| `DEPLOYMENT.md`     | 人类        | 部署速览（nginx/HTTPS/发布与回滚）            |
| `CHANGELOG.md`      | 人类        | 版本变更记录                                  |

> 后端部署细节（服务器目录、备份恢复、Cookie 巡检命令）见后端仓库
> `deploy/QUICKSTART.md`。
