# 3 批（SEC-14）：限流 zone 必须定义在 http 上下文。站点配置文件由 nginx.conf 的
# http{} 通过 sites-enabled include，因此本文件顶层指令就是 http 上下文；locations snippet 只引用。
# 登录/注册 5r/m，普通 API 30r/s；超限统一 429。
limit_req_zone $binary_remote_addr zone=algo_login:10m rate=5r/m;
limit_req_zone $binary_remote_addr zone=algo_api:10m rate=30r/s;
# 阶段 2 插件 token 端点：5r/m + burst 15（locations.inc 精确匹配引用）。
# burst 放宽是因为校队学生常共用同一 NAT 出口 IP，避免多人同时首次授权被 429。
limit_req_zone $binary_remote_addr zone=algo_plugin_token:10m rate=5r/m;
limit_req_status 429;

# ACME HTTP-01 验证 + HTTP 跳转到 HTTPS
server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    location /.well-known/acme-challenge/ {
        root ${ACME_WEBROOT};
    }

    location / {
        return 301 https://$host$request_uri;
    }
}

# HTTPS 站点
server {
    listen 443 ssl http2;
    server_name ${DOMAIN};

    ssl_certificate     ${SSL_CERT_PATH};
    ssl_certificate_key ${SSL_KEY_PATH};
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_session_cache   shared:${NGINX_SITE_NAME}:10m;
    ssl_session_timeout 10m;

    # 3 批（SEC-14）安全响应头（always：错误响应也带，避免 MIME 嗅探/点击劫持）
    add_header X-Content-Type-Options nosniff always;
    add_header X-Frame-Options SAMEORIGIN always;
    add_header Referrer-Policy strict-origin-when-cross-origin always;

    root ${APP_ROOT}/frontend/dist;
    index index.html;

    # 阶段 2 插件每页上传 body 可能超过默认 1m，放宽到 4m。
    client_max_body_size 4m;

    include /etc/nginx/snippets/${NGINX_SITE_NAME}-locations.conf;
}
