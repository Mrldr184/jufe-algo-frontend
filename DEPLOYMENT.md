# JUXFE Algo Frontend 部署说明（精简版）

> 本文是前端部署速览。完整服务器步骤与后端配合见后端仓库 `deploy/QUICKSTART.md`；
> 项目功能与本地开发见 [README.md](./README.md)。

## 部署形态

- 前端构建产物 `dist/` 由 **Nginx** 直接托管，启用 Vue Router history 回退（`try_files ... /index.html`）。
- API 请求由 Nginx 按前缀统一反向代理到**单进程后端** `juxfe-algo`（`127.0.0.1:8000`）并拼 `/v1`：
  `/api/user/*` → `/v1/user/*`、`/api/core/*` → `/v1/core/*`、`/api/agent/*` → `/v1/agent/*`。
- 入口配置包含登录/注册与普通 API 的限流、安全响应头；HTTPS 启用后明文兜底站点会被移除。
- 登录态由后端下发 HttpOnly Cookie（`juxfe_sid`），前端不接触令牌；生产环境必须使用 HTTPS。

## 环境要求

- 先完成后端首次部署（Nginx、PostgreSQL、Redis、`juxfe-algo` 就绪）。
- 服务器需安装 `nginx`、`gettext-base`（`envsubst`）与 Node.js 22+（用于构建前端）。

## 首次部署 / 重新部署

```bash
cd /opt/wust-algo/frontend
cp deploy/.env.example deploy/.env
nano deploy/.env     # 至少配置 DOMAIN；启用 HTTPS 时填 SSL_CERT_PATH / SSL_KEY_PATH

bash deploy/scripts/deploy-frontend.sh
```

日常完整发布（前后端一起，自动备份 + 失败回滚）在后端仓库执行：

```bash
cd /opt/wust-algo/tracker
bash deploy/scripts/preflight.sh
bash deploy/scripts/deploy-release.sh
```

## Nginx 产物与变量

脚本用 `deploy/nginx/` 模板渲染三个产物（不要手工改服务器上的 `/etc/nginx`）：

| 模板                     | 安装位置                                          | 作用                                                   |
| ------------------------ | ------------------------------------------------- | ------------------------------------------------------ |
| `locations.inc`          | `/etc/nginx/snippets/&lt;site&gt;-locations.conf` | 各 API 前缀反代、限流与安全头规则，HTTP/HTTPS 站点共用 |
| `wust-algo.conf.tpl`     | `/etc/nginx/sites-available/&lt;site&gt;`         | 明文站点（仅在未启用 HTTPS 时使用）                    |
| `wust-algo-ssl.conf.tpl` | `/etc/nginx/sites-available/&lt;site&gt;-ssl`     | 80 端口 ACME 校验与跳转 + 443 HTTPS 站点               |

`deploy/.env` 关键变量：`DOMAIN`、`NGINX_SITE_NAME`、`API_UPSTREAM`（默认 `127.0.0.1:8000`）、
`NGINX_PORT`（未启用 HTTPS 时的兜底端口）、`ACME_WEBROOT`、`SSL_CERT_PATH`、`SSL_KEY_PATH`。

## HTTPS

- 仅当 `SSL_CERT_PATH` 与 `SSL_KEY_PATH` 都已配置且文件存在时渲染 443 站点；否则保留明文兜底站点。
- 证书须为 PEM fullchain（服务器证书 + 中间证书），包含域名或 IP 的 SAN。
- HTTPS 启用后脚本会禁用系统默认站点并创建 `\${ACME_WEBROOT}/.well-known/acme-challenge`，
  供证书自动续期文件验证使用；`ACME_WEBROOT` 不要随意更改。

## 发布校验与回滚

- 完整发布由后端 `deploy-release.sh` 统一调度：备份前端 `dist` 与 nginx 站点 → 构建 → 安装 → `nginx -t` →
  未登录访问 `/api/user/auth/me` 应返回 401（证明反代与鉴权链路正常）。
- 任一步失败自动回滚到发布前备份并重启服务，备份保留在 `/opt/wust-algo/backups/release-<时间戳>/`。
- 单独更新前端后可手动巡检：`sudo nginx -t && sudo systemctl reload nginx`，并强制刷新浏览器缓存。

## 注意

- 服务器上禁止手工改 `/etc/nginx`、发布脚本或 systemd 单元；一切通过仓库脚本完成。
- `deploy/.env` 不在 git 里，也不要 `rm -rf` 仓库目录。
