# 1A 起后端只有一个进程（juxfe-algo，worker 监听 127.0.0.1:8000），
# /api/user/、/api/core/、/api/agent/ 统一反代到同一个 API_UPSTREAM 并拼 /v1。
# 注意：部署时只替换 API_UPSTREAM 这一个变量，nginx 自身的 $host/$remote_addr 必须原样保留。

location /api/user/ {
    proxy_pass http://${API_UPSTREAM}/v1/user/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /api/core/ {
    proxy_pass http://${API_UPSTREAM}/v1/core/;
    proxy_http_version 1.1;
    proxy_read_timeout 120s;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /api/agent/ {
    proxy_pass http://${API_UPSTREAM}/v1/agent/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# gateway(18080) 已随 1A 下线：未知 /api/ 路径直接 404，不再兜底反代。
location /api/ {
    return 404;
}

location / {
    try_files $uri $uri/ /index.html;
}
