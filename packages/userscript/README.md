# packages/userscript

浏览器油猴脚本（洛谷 / QOJ 提交同步）的**构建骨架**。

## 状态（2026-12-08，W1-F01）

- **源码缺失**：W0-08 源码考古结论 —— 前端仓全历史（272 commits / 30 refs / 49 dangling）内
  没有任何 `packages/` 对象；现有 `public/userscript/jufe-algo-sync.user.js`（101,290 B、@version 0.1.5）
  是上游构建产物，**作为行为 oracle 保留**，不是源码。
- 本目录当前只提供 **esbuild IIFE 构建骨架 + 现状校验**，不含业务源码。
- 业务源码由 **W3d-08** 以 bundle 为 oracle 重写后落入 `src/index.ts`，届时 `node packages/userscript/build.mjs`
  即可产出 IIFE 并覆盖 `public/userscript/`。

## 用法

```bash
node packages/userscript/build.mjs          # 源码缺失时只打印结论并 exit 0（CI 安全）
node packages/userscript/build.mjs --check  # 只校验 oracle 与配置，不重写产物
```

## 边界

- 构建产物 `public/userscript/*.js` 进 git（Tampermonkey 安装页直接取用）。
- 脚本协议常量由 W3d-08 定案（当前 bundle 硬编码 `https://47.98.117.254` 与旧端点，需改为新 `/api/plugin/*` 契约）。
