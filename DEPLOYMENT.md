# 前端部署速览

> 这篇是前端与 Nginx 部署 1 分钟速查。完整服务器部署和排障步骤看后端仓库 `deploy/QUICKSTART.md`；本地开发看 [README.md](./README.md)。

## 线上是怎么跑起来的

- 打包出来的静态文件 `dist/` 直接交给 **Nginx** 托管，同时开启 Vue Router history 回退（`try_files ... /index.html`），防止刷新子路由 404。
- 所有 `/api/*` 请求由 Nginx 转给本机单进程后端 `jufe-algo`（`127.0.0.1:8000`）并自动拼上 `/v1`：
  - `/api/user/*` → `/v1/user/*`
  - `/api/core/*` → `/v1/core/*`
  - `/api/agent/*` → `/v1/agent/*`
- Nginx 模板里已经配好了登录/注册限流、普通 API 限流和安全响应头；一旦启用 HTTPS，旧的明文兜底站点会自动停用删掉。
- 登录态走 HttpOnly Cookie（`jufe_sid`），生产环境必须用 HTTPS。

## 部署前确认装了什么

- 后端已经先部署好（PostgreSQL、Redis、`jufe-algo` 正常跑着）。
- 服务器装有 `nginx`、`gettext-base`（提供 `envsubst`）和 Node.js **22.12+**（打包前端用；与仓库 `engines: >=22.12 <23` / `.nvmrc` = 22.23.5 一致，**不要用系统默认的 24**）。

## 首次部署前端

```bash
cd /opt/wust-algo/frontend
cp deploy/.env.example deploy/.env
nano deploy/.env     # 填好 DOMAIN；开 HTTPS 时填 SSL_CERT_PATH 和 SSL_KEY_PATH

bash deploy/scripts/deploy-frontend.sh
```

以后日常更新，统一去后端目录跑全量发布脚本（前后端一起发，带备份和自动回滚）：

```bash
cd /opt/wust-algo/tracker
bash deploy/scripts/preflight.sh
bash deploy/scripts/deploy-release.sh
```

## Nginx 模板和环境变量说明

脚本会把 `deploy/nginx/` 下的模板渲染到系统目录（**不要手工改 `/etc/nginx`**）：

| 仓库模板                 | 渲染到服务器哪里                            | 作用                                               |
| ------------------------ | ------------------------------------------- | -------------------------------------------------- |
| `locations.inc`          | `/etc/nginx/snippets/<site>-locations.conf` | `/api/*` 反代、限流和安全头规则（HTTP/HTTPS 共用） |
| `wust-algo.conf.tpl`     | `/etc/nginx/sites-available/<site>`         | 明文兜底站点（只有在没配 HTTPS 证书时才启用）      |
| `wust-algo-ssl.conf.tpl` | `/etc/nginx/sites-available/<site>-ssl`     | 80 端口证书验证和跳 HTTPS + 443 端口 HTTPS 主站点  |

`deploy/.env` 里的常用变量：`DOMAIN`、`NGINX_SITE_NAME`、`API_UPSTREAM`（默认 `127.0.0.1:8000`）、`NGINX_PORT`（仅未开 HTTPS 时的调试端口）、`ACME_WEBROOT`、`SSL_CERT_PATH`、`SSL_KEY_PATH`。

## 关于 HTTPS 证书

- 只有 `SSL_CERT_PATH` 和 `SSL_KEY_PATH` 都填了且文件真实存在，脚本才会启用 443 站点并撤掉明文站点。
- 证书文件必须是 PEM fullchain（包含服务器证书和中间证书），并且匹配当前的域名或 IP。
- 启用 HTTPS 时脚本会自动建好 `${ACME_WEBROOT}/.well-known/acme-challenge` 供自动续期使用，`ACME_WEBROOT` 配好后不要乱改。

## 发布检查和回滚

- 走后端 `deploy-release.sh` 发布时，脚本会先备份 `dist` 和 Nginx 站点到 `/opt/wust-algo/backups/release-<时间戳>/`，上线后测 `nginx -t` 并请求 `/api/user/auth/me`（确认返回 401，证明反代和后端都通），失败就自动还原备份。
- 如果只是单独更新了前端，可以手动检查 `sudo nginx -t && sudo systemctl reload nginx`，然后在浏览器里强刷一下。

## 两条硬提醒

- 别上服务器手改 `/etc/nginx`、部署脚本或 systemd 文件，一切改仓库模板再发布。
- `deploy/.env` 没进 git，千万别 `rm -rf` 服务器上的 `frontend/` 目录。
