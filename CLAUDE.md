# CLAUDE.md

这个仓库给 AI 看的完整说明都在 [AGENTS.md](./AGENTS.md)，**一切以那边为准**。这里只留 5 句最关键的提醒，免得两份文档写重了对不上：

- 动代码前先读 [AGENTS.md](./AGENTS.md)，重点看「UI 规范（强制）」和「协作和发版的 3 条死规矩」
- 视觉以 [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)（v11 基线）为准；新按钮一律用 `src/components/ui/AppButton.vue`，颜色走主题变量
- Nginx 配置全部由 `deploy/nginx/` 模板生成，别上服务器手改 `/etc/nginx`
- 能不能合并看 GitHub 上 `Frontend CI` 有没有全绿，别凭本地感觉判断
- 合并完顺手确认远端只剩 `main`：`git ls-remote --heads origin`
