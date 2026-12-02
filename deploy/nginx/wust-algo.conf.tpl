# 3 批（SEC-14）：限流 zone（http 上下文；站点文件由 http{} include）。
# 与 HTTPS 模板同名 zone，二者同一时间只会启用一个，不会重复定义。
limit_req_zone $binary_remote_addr zone=algo_login:10m rate=5r/m;
limit_req_zone $binary_remote_addr zone=algo_api:10m rate=30r/s;
limit_req_status 429;

server {
    listen ${NGINX_PORT};
    server_name ${DOMAIN};

    root ${APP_ROOT}/frontend/dist;
    index index.html;

    # 3 批（SEC-14）安全响应头
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    include /etc/nginx/snippets/${NGINX_SITE_NAME}-locations.conf;
}
