# JUXFE Algo Frontend Agent Guide

所有后续前端开发都必须遵循 `DESIGN_SYSTEM.md`。

## Required UI Rules

- 新增按钮必须使用 `src/components/ui/AppButton.vue`。
- 不要新增局部 `.xxx-btn` 视觉样式；如果必须保留类名，只能用于布局，不负责颜色、字体、圆角和 hover。
- 颜色必须使用主题变量，禁止硬编码新的主题色。
- 字体必须继承全局字体，禁止局部改成 system-ui、Arial、微软雅黑等。
- hover 规则：普通/主按钮变为当前主题色；危险按钮变为 danger 红色。
- 新增页面必须检查四个主题和移动端断点，禁止整页横向溢出。
- 卡片和面板必须让内容留在卡片内：普通卡片不要固定高度，内容变多时自动撑开；超宽表格、热力图和长字段必须在卡片内部滚动或换行。
- API 错误展示必须使用 `Toast.stdResponse` 或 `normalizeApiError`，不要只写“操作失败”。

## Design Direction

JUXFE Algo 的界面应该像一个专业训练系统：清晰、克制、统一、有一点算法社区的酷感。不要用多余色块和重复边框堆页面，也不要把每个新功能做成独立视觉风格。

## 协作与发布约定

### 1. 不在服务器上临时改脚本

服务器上的代码更新与发布只允许使用仓库自带脚本：

```bash
cd /opt/wust-algo/tracker
git pull
bash deploy/scripts/preflight.sh
bash deploy/scripts/deploy-release.sh
```

禁止在服务器上用 `cat > 文件`、`sed -i` 等方式修改脚本或配置，
也禁止 `rm -rf` 删除仓库目录：`deploy/.env` 不在 git 里，
删除后会重新生成，与已初始化的数据库凭据不一致。

### 2. 先在能运行的环境验证，再推送

依赖升级、构建相关改动，先本地或服务器实际验证，再 commit / push：

```bash
npm run build
npm run test
npm run format:check
```

CI 单次运行约 1-2 分钟，不要用它当调试器。

### 3. 走 GitHub Flow，不绕过检查

- 分支命名：`fix/xxx`、`feat/xxx`、`docs/xxx`
- 推送后开 PR，CI 全绿再 squash 合并，合并后删除分支
- 遇到 CI 或脚手架本身的缺陷（例如镜像源不支持 `npm audit` 接口），
  修它并提 PR，而不是删除检查或加 `|| true` 糊过去

## 注意事项

- `deploy/.env` 含站点域名与上游地址，**不进 git**；服务器上用
  `deploy/.env.example` 复制后按实际部署填写
- nginx 配置由 `deploy/scripts/deploy-frontend.sh` 用模板渲染，
  不要手工改 `/etc/nginx/sites-available/wust-algo`
- 默认注册邀请码提示位于 `src/views/Dashboard/System.vue`
