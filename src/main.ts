/**
 * 应用入口（F01/F03/F04/F07）：组合根。
 *
 * 顺序（与后端 cmd/server 一致的思路：显式构造，不用 init/全局单例）：
 *   pinia → 主题引导 → 路由守卫（内部用 auth store）→ 挂载
 * 图标：共享五态组件（Empty/Error/NoPermission）沿用 FontAwesome 图标，
 * 这里只按需注册用到的 5 个 solid 图标（不做 v1 的全量注册）。
 */
import { createApp, watch } from "vue"
import { library } from "@fortawesome/fontawesome-svg-core"
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome"
import {
  faCircleExclamation,
  faInbox,
  faLock,
  faMagnifyingGlass,
  faTrophy,
} from "@fortawesome/free-solid-svg-icons"
import { createPinia } from "pinia"

import App from "./App.vue"
import router from "@/app/router"
import { installRoutePrefetch } from "@/app/routePrefetch"
import { installAuthClientHooks, useAuthStore } from "@/shared/stores/auth"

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

// 只注册共享五态组件用到的图标（按需，避免全量引入）
library.add(faCircleExclamation, faInbox, faLock, faMagnifyingGlass, faTrophy)

const pinia = createPinia()
const app = createApp(App)

app.component("font-awesome-icon", FontAwesomeIcon)
app.use(pinia)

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
