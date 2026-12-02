# JUXFE Algo Frontend — Agent Guide

本文件是本仓库对 AI 助手的**唯一权威说明**。动代码前先读完本文；
其他文档的职责见文末「文档地图」，不要在别处重复维护同类信息。

## 项目概览

校队算法训练数据平台前端。展示 OJ 绑定与同步状态、刷题统计与热力图、排名、
团队、消息、比赛与后台管理。数据全部来自后端，前端不直接抓取任何 OJ。

- 上游：[WUSTACM/WUST-Algo-Frontend](https://github.com/WUSTACM/WUST-Algo-Frontend)（MIT）
- 后端仓库：[Mrldr184/juxfe-algo-backend](https://github.com/Mrldr184/juxfe-algo-backend)
- 支持平台：CodeForces、NowCoder、LuoGu、AtCoder、QOJ
- **不支持 LeetCode（力扣）**，绑定入口在界面中已注释掉

## 技术栈

Vue 3（`<script setup lang="ts">`）· TypeScript 5.9 · Vite · Pinia · Vue Router ·
Axios · ECharts + vue-echarts · 纯 CSS 自定义属性（无 Tailwind / 预处理器 / 组件库）
Node `^20.19.0 || >=22.12.0`

## 常用命令

```bash
npm ci               # 安装依赖（CI 用 ci，不要用 install）
npm run dev          # 开发服务器（端口与代理见 vite.config.ts）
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
`npm audit --omit=dev --audit-level=high` → shellcheck → `npm run lint` →
`npm run format:check` → `npm run test` → `npm run build` → 上传 dist。

## 目录结构

```
src/
├── views/         # 页面级组件（一路由一文件），Dashboard/ 为后台页
├── components/    # 可复用组件（热力图、排名、Toast 等）
│   └── ui/        # 统一 UI 原子组件（AppButton 等）
├── stores/        # Pinia：useUserStore（鉴权）、useBotLogStore
├── router/        # 路由与守卫
├── utils/         # API、JWT、哈希、校验、Toast、业务规则计算
├── assets/css/    # 主题变量、字号、全局样式
└── sql/           # 不入构建的辅助 SQL
deploy/            # 部署脚本与 nginx 模板
```

## 架构要点

### API 层

所有接口集中在 `src/utils/api.ts` 的 `API` 类中，按命名空间静态分组：
`API.user.auth.*`、`API.user.profile.*`、`API.user.group.*`、`API.core.*`、`API.agent.*`。

统一返回 `stdResponse<T>`（`{ message, success, data }`）。带登录态的请求附加
`Bearer` JWT。密码在前端做 SHA-256 后再提交。

请求路径统一以 `/api/user|core|agent/*` 开头：生产环境由 nginx 反代到对应后端服务，
开发环境由 Vite proxy 转发（见 `vite.config.ts`）。

### 路由与鉴权

`src/router/index.ts`，两个守卫：`loginGuard`（要求登录）、`adminGuard`（要求管理员）。
页面组件全部通过动态 `import()` 懒加载。

### 状态管理

- `useUserStore`（`src/stores/user.ts`）— 登录态、用户资料、角色判断
  （`isAdmin` = roleId 1，`isCoach` = roleId 2）
- `useBotLogStore`（`src/stores/bot-log.ts`）— 机器人消息日志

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

## 设计方向

JUXFE Algo 的界面应该像一个专业训练系统：清晰、克制、统一、有一点算法社区的酷感。
不要用多余色块和重复边框堆页面，也不要把每个新功能做成独立视觉风格。

## 协作与发布约定

### 1. 不在服务器上临时改脚本

服务器上的代码更新与发布只允许使用仓库自带脚本：

```bash
cd /opt/wust-algo/tracker
git pull
bash deploy/scripts/preflight.sh
bash deploy/scripts/deploy-release.sh
```

nginx 配置由 `deploy/scripts/deploy-frontend.sh` 用 `deploy/nginx/` 下的模板渲染，
不要手工改 `/etc/nginx/sites-available/*`。`deploy/.env` 不在 git 里，
也不要 `rm -rf` 仓库目录。

### 2. 先验证，再推送

依赖升级、构建相关改动，先在本地或服务器实际验证，再 commit / push：

```bash
npm run build
npm run test
npm run format:check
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

| 文档                | 面向        | 内容                                |
| ------------------- | ----------- | ----------------------------------- |
| `AGENTS.md`（本文） | AI 助手     | 权威说明：结构、命令、UI 规范、约定 |
| `CLAUDE.md`         | Claude Code | 仅指针，指向本文                    |
| `DESIGN_SYSTEM.md`  | 人类 + AI   | 设计系统细节与组件用法              |
| `README.md`         | 人类        | 功能概览、部署流程、接口清单        |
| `DEPLOYMENT.md`     | 人类        | 部署与 nginx/HTTPS 细节             |
| `CHANGELOG.md`      | 人类        | 版本变更记录                        |
