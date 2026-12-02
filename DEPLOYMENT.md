# JUXFE Algo Frontend Deployment

This repository contains the Vue/Vite frontend deployment files for JUXFE Algo.

## Prerequisites

Run the backend deployment first so the gateway is available at `127.0.0.1:18080`
(`GATEWAY_ADDR` in the backend `deploy/.env`).

The default deployment user is `acm_tracker`, matching the backend deployment templates.

## One-Time Deployment

```bash
cd /opt/wust-algo
git clone https://github.com/Mrldr184/juxfe-algo-frontend.git frontend
cd /opt/wust-algo/frontend

cp deploy/.env.example deploy/.env
nano deploy/.env

sudo apt update
sudo apt install -y nginx gettext-base

bash deploy/scripts/deploy-frontend.sh
```

The script runs:

- `npm ci`
- `npm run build`
- Nginx site installation
- Nginx config test and reload

## Re-Deploy After Code Changes

```bash
cd /opt/wust-algo/frontend
git pull
bash deploy/scripts/deploy-frontend.sh
```

## Nginx Behavior

The script renders three artifacts from `deploy/nginx/`:

| 文件                     | 安装位置                                    | 作用                                       |
| ------------------------ | ------------------------------------------- | ------------------------------------------ |
| `locations.inc`          | `/etc/nginx/snippets/<site>-locations.conf` | 各服务前缀转发规则，供 HTTP/HTTPS 站点共用 |
| `wust-algo.conf.tpl`     | `/etc/nginx/sites-available/<site>`         | HTTP 站点，监听 `NGINX_PORT`               |
| `wust-algo-ssl.conf.tpl` | `/etc/nginx/sites-available/<site>-ssl`     | 80 端口 ACME 验证与跳转 + 443 HTTPS 站点   |

生成的站点会：

- serves `dist/` as the Vue static site
- 将 `/api/user/`、`/api/core/`、`/api/agent/`、`/api/` 转发到对应上游
- supports Vue Router history mode with `try_files ... /index.html`

## HTTPS（可选）

在 `deploy/.env` 中配置证书与私钥路径后重新执行部署脚本即可启用 443：

```ini
ACME_WEBROOT=/var/www/certbot
SSL_CERT_PATH=/etc/nginx/ssl/47.98.117.254.cer
SSL_KEY_PATH=/etc/nginx/ssl/47.98.117.254.key
```

行为说明：

- 仅当 `SSL_CERT_PATH` 与 `SSL_KEY_PATH` **都已填写且文件存在**时才会渲染 HTTPS 站点；
  否则跳过，并在需要时清理残留的 `<site>-ssl`，避免 nginx 因引用缺失证书而启动失败
- HTTPS 站点启用后，脚本会创建 `${ACME_WEBROOT}/.well-known/acme-challenge`，
  并禁用系统默认站点 `/etc/nginx/sites-enabled/default`（它与模板的 80 端口
  `default_server` 冲突）
- `ACME_WEBROOT` 是证书自动续期（acme.sh / ZeroSSL 文件验证）依赖的路径，不要随意更改
- 证书须为 PEM fullchain（服务器证书 + 中间证书）

> 未配置 SSL 时，站点仍通过 `http://<DOMAIN>:<NGINX_PORT>` 正常提供服务。
