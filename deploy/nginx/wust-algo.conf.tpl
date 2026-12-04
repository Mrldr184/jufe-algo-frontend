# 3 批（SEC-14）：限流 zone（http 上下文；站点文件由 http{} include）。
# 与 HTTPS 模板同名 zone，二者同一时间只会启用一个，不会重复定义。
limit_req_zone $binary_remote_addr zone=algo_login:10m rate=5r/m;
limit_req_zone $binary_remote_addr zone=algo_api:10m rate=30r/s;
# 阶段 2 插件 token 端点：5r/m + burst 15（locations.inc 精确匹配引用）。
# burst 放宽是因为校队学生常共用同一 NAT 出口 IP，避免多人同时首次授权被 429。
limit_req_zone $binary_remote_addr zone=algo_plugin_token:10m rate=5r/m;
limit_req_status 429;

server {
    listen ${NGINX_PORT};
    server_name ${DOMAIN};

    root ${APP_ROOT}/frontend/dist;
    index index.html;

    # 阶段 2 插件每页上传 body 可能超过默认 1m，放宽到 4m。
    client_max_body_size 4m;

    # 3 批（SEC-14）安全响应头
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    include /etc/nginx/snippets/${NGINX_SITE_NAME}-locations.conf;
}
