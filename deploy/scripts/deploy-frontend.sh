#!/usr/bin/env bash
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
deploy_dir="$(cd "${script_dir}/.." && pwd)"
repo_dir="$(cd "${deploy_dir}/.." && pwd)"

if [[ ! -f "${deploy_dir}/.env" ]]; then
  cp "${deploy_dir}/.env.example" "${deploy_dir}/.env"
  echo "Created ${deploy_dir}/.env from .env.example. Edit it, then rerun this command."
  exit 1
fi

set -a
# shellcheck disable=SC1090,SC1091
source "${deploy_dir}/.env"
set +a

# 1A 起后端是单进程 juxfe-algo（127.0.0.1:8000），所有 /api/* 都反代到同一个地址。
# 服务器上的旧 .env 只有 USER_UPSTREAM（8000）与已废弃的 BACKEND_UPSTREAM（18080），
# 因此只兼容 USER_UPSTREAM；BACKEND_UPSTREAM 一律忽略（gateway 已下线）。
API_UPSTREAM="${API_UPSTREAM:-${USER_UPSTREAM:-127.0.0.1:8000}}"
export API_UPSTREAM

for command_name in envsubst npm sudo nginx systemctl; do
  if ! command -v "${command_name}" >/dev/null 2>&1; then
    echo "Missing required command: ${command_name}"
    exit 1
  fi
done

run_sudo() {
  if [[ -n "${SUDO_PASSWORD:-}" ]]; then
    printf "%s\n" "${SUDO_PASSWORD}" | sudo -S "$@"
  else
    sudo "$@"
  fi
}

echo "Installing frontend dependencies..."
cd "${repo_dir}"
npm ci --include=dev --no-audit

echo "Checking production dependency audit..."
# 部分镜像源（如 npmmirror）未实现 /-/npm/v1/security/* 接口，
# 此时审计无法执行，不应阻断发布；仓库 CI 的
# "Production dependency audit" 步骤仍会在推送时强制校验。
if ! npm audit --omit=dev --audit-level=high; then
  echo "WARNING: production dependency audit failed or is unavailable on the configured registry."
  echo "WARNING: CI enforces this check on push; confirm dependencies before relying on this release."
fi

echo "Building frontend..."
npm run build

echo "Removing build-time dependencies..."
rm -rf node_modules

ACME_WEBROOT="${ACME_WEBROOT:-/var/www/certbot}"

echo "Rendering shared proxy locations (API_UPSTREAM=${API_UPSTREAM})..."
snippet_dir="/etc/nginx/snippets"
tmp_snippet="$(mktemp)"
# shellcheck disable=SC2016
# 只替换 ${API_UPSTREAM}，nginx 自身的 $host/$remote_addr 必须原样保留。
envsubst '${API_UPSTREAM}' < "${deploy_dir}/nginx/locations.inc" > "${tmp_snippet}"
run_sudo install -d -m 0755 "${snippet_dir}"
run_sudo install -m 0644 "${tmp_snippet}" "${snippet_dir}/${NGINX_SITE_NAME}-locations.conf"
rm -f "${tmp_snippet}"

ssl_enabled=0
if [[ -n "${SSL_CERT_PATH:-}" && -n "${SSL_KEY_PATH:-}" && -f "${SSL_CERT_PATH}" && -f "${SSL_KEY_PATH}" ]]; then
  ssl_enabled=1
fi

ssl_site="${NGINX_SITE_NAME}-ssl"
https_url=""

if (( ssl_enabled == 1 )); then
  echo "Installing HTTPS site..."
  tmp_ssl="$(mktemp)"
  # shellcheck disable=SC2016
  envsubst '${DOMAIN} ${APP_ROOT} ${NGINX_SITE_NAME} ${SSL_CERT_PATH} ${SSL_KEY_PATH} ${ACME_WEBROOT}' \
    < "${deploy_dir}/nginx/wust-algo-ssl.conf.tpl" > "${tmp_ssl}"
  run_sudo install -d -m 0755 "${ACME_WEBROOT}/.well-known/acme-challenge"
  run_sudo install -m 0644 "${tmp_ssl}" "/etc/nginx/sites-available/${ssl_site}"
  run_sudo ln -sfn "/etc/nginx/sites-available/${ssl_site}" "/etc/nginx/sites-enabled/${ssl_site}"
  rm -f "${tmp_ssl}"

  # 本模板占用 80 端口的 default_server，需禁用系统默认站点避免冲突
  if [[ -e /etc/nginx/sites-enabled/default ]]; then
    echo "Disabling system default Nginx site (conflicts with ACME/80 block)..."
    run_sudo rm -f /etc/nginx/sites-enabled/default
  fi

  # 收口明文 ${NGINX_PORT}（默认 8088）：HTTPS 已启用时删除明文站点，
  # 避免绕过 HTTPS 的入口（1B 起 Cookie 设为 Secure，必须全站走 HTTPS）。
  if [[ -e "/etc/nginx/sites-enabled/${NGINX_SITE_NAME}" || -e "/etc/nginx/sites-available/${NGINX_SITE_NAME}" ]]; then
    echo "Disabling plaintext site on port ${NGINX_PORT:-8088} (HTTPS is enabled)..."
    run_sudo rm -f "/etc/nginx/sites-enabled/${NGINX_SITE_NAME}" "/etc/nginx/sites-available/${NGINX_SITE_NAME}"
    echo "REMINDER: 请在阿里云安全组关闭 ${NGINX_PORT:-8088} 入站放行。"
  fi

  https_url="https://${DOMAIN}"
else
  echo "Installing plaintext Nginx site (port ${NGINX_PORT:-8088})..."
  tmp_conf="$(mktemp)"
  # shellcheck disable=SC2016
  envsubst '${DOMAIN} ${NGINX_PORT} ${APP_ROOT} ${NGINX_SITE_NAME}' \
    < "${deploy_dir}/nginx/wust-algo.conf.tpl" > "${tmp_conf}"
  run_sudo install -m 0644 "${tmp_conf}" "/etc/nginx/sites-available/${NGINX_SITE_NAME}"
  rm -f "${tmp_conf}"
  run_sudo ln -sfn "/etc/nginx/sites-available/${NGINX_SITE_NAME}" "/etc/nginx/sites-enabled/${NGINX_SITE_NAME}"

  echo "HTTPS site skipped: SSL_CERT_PATH / SSL_KEY_PATH not configured or files missing."
  # 未启用 HTTPS 时清理残留的 ssl 站点，避免 nginx 引用缺失证书而启动失败
  if [[ -e "/etc/nginx/sites-enabled/${ssl_site}" || -e "/etc/nginx/sites-available/${ssl_site}" ]]; then
    run_sudo rm -f "/etc/nginx/sites-enabled/${ssl_site}" "/etc/nginx/sites-available/${ssl_site}"
    echo "Removed stale HTTPS site: ${ssl_site}"
  fi
fi

# 渲染完成后先校验语法再 reload：配置错误时 nginx 继续跑旧配置，不会整站挂掉。
run_sudo nginx -t
run_sudo systemctl reload nginx

if [[ -n "${https_url}" ]]; then
  echo "Frontend deployment finished: ${https_url}"
else
  echo "Frontend deployment finished for http://${DOMAIN}:${NGINX_PORT:-8088}"
fi
