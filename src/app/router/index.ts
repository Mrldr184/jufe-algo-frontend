/**
 * 路由与守卫（F03；依据 00 §6 / 附录 J / 08 §0.1）。
 *
 * 分层：src/app 负责入口与守卫，src/pages 只做路由级编排，features 提供数据与组件。
 * 守卫口径：
 * - meta.public：仅 /login、/register；其余要求会话已初始化且已登录。
 * - meta.requiresRole：staff = 助教/管理员/教师；admin = 仅管理员。
 * - 不满足 → /403（显式页，不静默回首页）；未登录 → /login?redirect=<站内路径>。
 */
import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router"
import { useAuthStore, safeRedirect, LOGIN_PATH } from "@/shared/stores/auth"

declare module "vue-router" {
  interface RouteMeta {
    /** 公开页（不需要会话） */
    public?: boolean
    /** 角色要求：staff（助教/管理员/教师）或 admin（仅管理员） */
    requiresRole?: "staff" | "admin"
    /** 顶栏标题（壳的文案唯一来源） */
    title?: string
    /** 顶栏副标题 */
    subtitle?: string
  }
}

/** 页面按目录懒加载（pages 下每个目录一个路由级页面） */
const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "Home",
    component: () => import("@/pages/home/HomePage.vue"),
    meta: { title: "主页", subtitle: "今天也来刷两题吧" },
  },
  {
    path: "/login",
    name: "Login",
    component: () => import("@/pages/login/LoginPage.vue"),
    meta: { public: true, title: "登录", subtitle: "" },
  },
  {
    path: "/register",
    name: "Register",
    component: () => import("@/pages/register/RegisterPage.vue"),
    meta: { public: true, title: "注册", subtitle: "" },
  },
  {
    path: "/403",
    name: "Forbidden",
    component: () => import("@/pages/forbidden/ForbiddenPage.vue"),
    meta: { title: "无权限", subtitle: "当前角色不能访问该页面" },
  },
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/pages/not-found/NotFoundPage.vue"),
    meta: { public: true, title: "页面不存在", subtitle: "404" },
  },
]

export const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  scrollBehavior: () => ({ top: 0 }),
})

/** 全局前置守卫：会话恢复 → 登录校验 → 角色校验 */
router.beforeEach(async (to) => {
  const auth = useAuthStore()
  const isPublic = to.meta.public === true

  // 公开页：已登录访问 /login 时回落地页（避免重复登录）
  if (isPublic) {
    if (to.name === "Login" || to.name === "Register") {
      await auth.ensureInitialized()
      if (auth.isLogin) {
        const { landingPathFor } = await import("@/shared/stores/auth")
        return { path: landingPathFor(auth.role) }
      }
    }
    return true
  }

  // 私有页：先恢复会话（并发去重，失败可重试）
  const loggedIn = await auth.ensureInitialized()
  if (!loggedIn) {
    return { path: LOGIN_PATH, query: { redirect: safeRedirect(to.fullPath) } }
  }

  // 角色守卫（后端仍会二次校验；前端只做显示/路由守卫 —— 08 §0.1 末句）
  if (to.meta.requiresRole === "admin" && !auth.isAdmin) {
    return { name: "Forbidden", query: { from: to.fullPath } }
  }
  if (to.meta.requiresRole === "staff" && !auth.isStaff) {
    return { name: "Forbidden", query: { from: to.fullPath } }
  }
  return true
})

/** 全局后置：设置文档标题（壳的 title 单一来源） */
router.afterEach((to) => {
  const title = to.meta.title
  document.title = title ? `${title} · JUFE Algo` : "JUFE Algo"
})

export default router
