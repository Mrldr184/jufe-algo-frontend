# CLAUDE.md

这个仓库给 AI 看的完整说明都在 [AGENTS.md](./AGENTS.md)，**一切以那边为准**。这里只留 5 句最关键的提醒，免得两份文档写重了对不上：

- 动代码前先读 [AGENTS.md](./AGENTS.md)，重点看「数据层 / 路由权限 / UI 硬规则」和「协作红线」。
- 页面不直接发请求、不 import 生成类型；请求统一走 `features/<domain>/api.ts` → `@/shared/api/client`。
- 视觉以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md) 为准：主题「安静的计分板」，三主题一致；图标用 `@lucide/vue`，西文/数字使用自托管 Inter，中文回落系统字体。
- 能不能合并看 GitHub 上 `Frontend CI` 有没有全绿（lint / format / test / build / gen:api diff），别凭本地感觉判断。
- 分支：GitHub Flow —— `main` 是发布分支，开发从 `main` 拉 `dev/<主题>`，完成后提 PR（squash）合回 `main`；不得直接提交或推送 `main`，也不在已停用的 `refactor/greenfield` 上开发。
