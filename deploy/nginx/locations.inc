# 1A 起后端只有一个进程（juxfe-algo，worker 监听 127.0.0.1:8000），
# /api/user/、/api/core/、/api/agent/ 统一反代到同一个 API_UPSTREAM 并拼 /v1。
# 注意：部署时只替换 API_UPSTREAM 这一个变量，nginx 自身的 $host/$remote_addr 必须原样保留。
#
# 3 批（SEC-14 / OPS-02）：限流 + 安全头。
# - 登录/注册 5r/m（burst=5 nodelay），普通 API 30r/s（burst=60 nodelay）；
# - 限流 zone 定义在站点模板（http 上下文）里，本 snippet 只引用，避免重复定义；
# - 超限返回 429（limit_req_status 在站点模板里设置）。

# 登录/注册：精确匹配优先于 /api/user/ 前缀，单独走登录限流 zone。
location = /api/user/auth/login {
    limit_req zone=algo_login burst=5 nodelay;
    proxy_pass http://${API_UPSTREAM}/v1/user/auth/login;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location = /api/user/auth/register {
    limit_req zone=algo_login burst=5 nodelay;
    proxy_pass http://${API_UPSTREAM}/v1/user/auth/register;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

# 阶段 2 插件 token 端点（v5 §6.5）：无 Cookie、PKCE 换 device_token，
# 单独 5r/m 限流防暴力枚举；精确匹配优先于 /api/user/ 前缀。
location = /api/user/plugin/luogu/token {
    # 校队学生常共用同一 NAT 出口 IP，burst 放宽到 15 容忍多人同时首次授权；
    # 稳态仍是 5r/m（zone 在站点模板定义），只防暴力枚举，不误伤正常授权。
    limit_req zone=algo_plugin_token burst=15 nodelay;
    proxy_pass http://${API_UPSTREAM}/v1/user/plugin/luogu/token;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /api/user/ {
    limit_req zone=algo_api burst=60 nodelay;
    proxy_pass http://${API_UPSTREAM}/v1/user/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /api/core/ {
    limit_req zone=algo_api burst=60 nodelay;
    proxy_pass http://${API_UPSTREAM}/v1/core/;
    proxy_http_version 1.1;
    proxy_read_timeout 120s;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location /api/agent/ {
    limit_req zone=algo_api burst=60 nodelay;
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

# 阶段 2 浏览器插件静态资源占位（docs/18 H-01 / BUG-06）：文件不存在必须 404，
# 不能回退到 SPA index.html（油猴会把 200 HTML 当脚本 → 静默失败）。
location /userscript/ {
    try_files $uri =404;
    # 脚本更新靠 @version 比对，必须禁止缓存（不用 add_header，避免覆盖 server 级安全头）。
    expires -1;
    types {
        application/javascript js;
    }
}

location / {
    try_files $uri $uri/ /index.html;
}
