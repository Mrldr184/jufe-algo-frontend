/**
 * 应用入口：组合根。
 *
 * 顺序（与后端 cmd/server 一致的思路：显式构造，不用 init/全局单例）：
 *   pinia → 主题引导 → 路由守卫（内部用 auth store）→ 挂载
 * 图标由各组件从 @lucide/vue 按需引入，不再全局注册。
 */
import { createApp, watch } from "vue"
import { createPinia } from "pinia"

import App from "./App.vue"
import router from "@/app/router"
import { installRoutePrefetch } from "@/app/routePrefetch"
import { installAuthApi, installAuthClientHooks, useAuthStore } from "@/shared/stores/auth"
// 会话 store 只认 SessionApi 端口，HTTP 实现由这里装进去。直接引深路径而不走 @/features/auth 桶：
// 桶会连带导出登录/注册表单组件，把它们拉进入口 chunk。
import { sessionApi } from "@/features/auth/api"

// 自托管 Inter Variable：仅 wght 正体（无 italic/opsz），unicode-range 让浏览器只取所需子集
import "@fontsource-variable/inter/wght.css"
import "./assets/css/theme.css"
import "./assets/css/design-system.css"
import "./assets/css/contests.css"
import "./assets/css/contests-filters.css"
import "./assets/css/contests-records.css"
import "./assets/css/contests-calendar.css"
import "./assets/css/home-heatmap.css"
import "./assets/css/rank-self.css"
// 全局动效兜底：隐藏 LoadingState 暂停动画 + 减少动态偏好下的过渡/动画降级。
import "./assets/css/motion-stability.css"
// 报告打印样式必须全局且最后引入：@page / @media print 覆盖三主题与 app shell。
import "./assets/css/report-print.css"

const pinia = createPinia()
const app = createApp(App)

app.use(pinia)

// 会话接口注入必须早于第一次会话探测（路由守卫会发）；漏注入时 store 直接抛错，不会静默。
installAuthApi(sessionApi)

// 把 401 → /login 的行为接到 client 上（必须早于首次请求）
installAuthClientHooks((problem) => {
  const current = router.currentRoute.value
  if (current.name === "Login") return
  void router.push({
    path: "/login",
    query: { redirect: current.fullPath, reason: problem.code },
  })
})

app.use(router)

// 路由 chunk 预热：会话就绪后空闲预取当前角色可访问的页面；悬停/聚焦站内链接时预取目标页面。
// 只调用页面组件的动态 import，不导航、不跑守卫，因此不会触发业务请求或改变权限。
const auth = useAuthStore(pinia)
const routePrefetch = installRoutePrefetch(router, {
  getContext: () =>
    auth.initialized
      ? { isLogin: auth.isLogin, isStaff: auth.isStaff, isAdmin: auth.isAdmin }
      : null,
})
watch(
  () => [auth.initialized, auth.isLogin, auth.role] as const,
  ([initialized]) => {
    if (initialized) routePrefetch.prefetchAccessible()
  },
  { immediate: true },
)

app.mount("#app")
