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

    root ${APP_ROOT}/frontend/dist;
    index index.html;

    include /etc/nginx/snippets/${NGINX_SITE_NAME}-locations.conf;
}
