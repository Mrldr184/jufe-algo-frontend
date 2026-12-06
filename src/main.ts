import { createApp } from "vue"
import { createPinia } from "pinia"

import App from "./App.vue"
import router from "./router"
import ToastPlugin from "./plugins/toast"

// FontAwesome 图标库
import { library } from "@fortawesome/fontawesome-svg-core"
import { FontAwesomeIcon } from "@fortawesome/vue-fontawesome"
import {
  faUser,
  faHome,
  faSun,
  faMoon,
  faTrophy,
  faCrosshairs,
  faGlobe,
  faGaugeHigh,
  faChartLine,
  faPeopleGroup,
  faFlag,
  faStar,
  faList,
  faComment,
  faCalendarDays,
  faBullhorn,
  faBell,
  faThumbtack,
  faArrowRight,
  faNewspaper,
  faEnvelope,
  faKey,
  faServer,
  faDatabase,
  faArrowsRotate,
  faMagnifyingGlassChart,
  faClipboardList,
  faInbox,
  faLock,
  faMagnifyingGlass,
  faCircleExclamation,
  faBars,
  faChevronDown,
  faBookOpen,
  faImage,
  faImages,
  faUsers,
  faThumbsUp,
  faEye,
  faFileImport,
  faFileExport,
  faSchool,
  faChalkboardUser,
} from "@fortawesome/free-solid-svg-icons"

// 主题
import "./assets/css/theme.css"
// 字号
import "./assets/css/fontsize.css"
// 设计系统与历史按钮兼容层
import "./assets/css/design-system.css"

library.add(
  faUser,
  faHome,
  faSun,
  faMoon,
  faTrophy,
  faCrosshairs,
  faGlobe,
  faGaugeHigh,
  faChartLine,
  faPeopleGroup,
  faFlag,
  faStar,
  faList,
  faComment,
  faCalendarDays,
  faBullhorn,
  faBell,
  faEnvelope,
  faKey,
  faServer,
  faDatabase,
  faArrowsRotate,
  faMagnifyingGlassChart,
  faClipboardList,
  faThumbtack,
  faArrowRight,
  faNewspaper,
  faInbox,
  faLock,
  faMagnifyingGlass,
  faCircleExclamation,
  faBars,
  faChevronDown,
  faBookOpen,
  faImage,
  faImages,
  faUsers,
  faThumbsUp,
  faEye,
  faFileImport,
  faFileExport,
  faSchool,
  faChalkboardUser,
)

const pinia = createPinia()
const app = createApp(App)

app.component("font-awesome-icon", FontAwesomeIcon)
app.use(pinia)
app.use(router)
app.use(ToastPlugin)

app.mount("#app")

/* 路由空闲预取（PR7）：只预热 KeepAlive 白名单页的 chunk，不新增依赖；失败静默 */
const PREFETCH_VIEWS: Array<() => Promise<unknown>> = [
  () => import("@/views/Home.vue"),
  () => import("@/views/Contest.vue"),
  () => import("@/views/Training.vue"),
  () => import("@/views/Rank.vue"),
  () => import("@/views/CoachOverview.vue"),
  () => import("@/views/Tasks.vue"),
]

const prefetchMainRoutes = (): void => {
  if (typeof navigator !== "undefined") {
    const { connection } = navigator as Navigator & {
      connection?: { saveData?: boolean }
    }
    if (connection?.saveData) return
  }
  void Promise.allSettled(PREFETCH_VIEWS.map((loadView) => loadView()))
}

void router.isReady().then(() => {
  const idleCallback = (
    window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => void
    }
  ).requestIdleCallback
  if (typeof idleCallback === "function") {
    idleCallback(prefetchMainRoutes, { timeout: 3000 })
    return
  }
  window.setTimeout(prefetchMainRoutes, 1500)
})
