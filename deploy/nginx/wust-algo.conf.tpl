server {
    listen ${NGINX_PORT};
    server_name ${DOMAIN};

    root ${APP_ROOT}/frontend/dist;
    index index.html;

    include /etc/nginx/snippets/${NGINX_SITE_NAME}-locations.conf;
}
