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

echo "Rendering shared proxy locations..."
snippet_dir="/etc/nginx/snippets"
tmp_snippet="$(mktemp)"
# shellcheck disable=SC2016
envsubst '${BACKEND_UPSTREAM} ${USER_UPSTREAM} ${CORE_UPSTREAM} ${AGENT_UPSTREAM}' \
  < "${deploy_dir}/nginx/locations.inc" > "${tmp_snippet}"
run_sudo install -d -m 0755 "${snippet_dir}"
run_sudo install -m 0644 "${tmp_snippet}" "${snippet_dir}/${NGINX_SITE_NAME}-locations.conf"
rm -f "${tmp_snippet}"

echo "Installing Nginx site..."
tmp_conf="$(mktemp)"
# shellcheck disable=SC2016
envsubst '${DOMAIN} ${NGINX_PORT} ${APP_ROOT} ${NGINX_SITE_NAME}' \
  < "${deploy_dir}/nginx/wust-algo.conf.tpl" > "${tmp_conf}"
run_sudo install -m 0644 "${tmp_conf}" "/etc/nginx/sites-available/${NGINX_SITE_NAME}"
rm -f "${tmp_conf}"
run_sudo ln -sfn "/etc/nginx/sites-available/${NGINX_SITE_NAME}" "/etc/nginx/sites-enabled/${NGINX_SITE_NAME}"

# HTTPS 站点：仅在证书与私钥路径都已配置且文件存在时启用
ssl_site="${NGINX_SITE_NAME}-ssl"
if [[ -n "${SSL_CERT_PATH:-}" && -n "${SSL_KEY_PATH:-}" && -f "${SSL_CERT_PATH}" && -f "${SSL_KEY_PATH}" ]]; then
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
  https_url="https://${DOMAIN}"
else
  echo "HTTPS site skipped: SSL_CERT_PATH / SSL_KEY_PATH not configured or files missing."
  # 未启用 HTTPS 时清理残留的 ssl 站点，避免 nginx 引用缺失证书而启动失败
  if [[ -e "/etc/nginx/sites-enabled/${ssl_site}" || -e "/etc/nginx/sites-available/${ssl_site}" ]]; then
    run_sudo rm -f "/etc/nginx/sites-enabled/${ssl_site}" "/etc/nginx/sites-available/${ssl_site}"
    echo "Removed stale HTTPS site: ${ssl_site}"
  fi
  https_url=""
fi

run_sudo nginx -t
run_sudo systemctl reload nginx

echo "Frontend deployment finished for http://${DOMAIN}:${NGINX_PORT}"
if [[ -n "${https_url}" ]]; then
  echo "HTTPS enabled: ${https_url}"
fi
