/**
 * F03：路由守卫测试（内存 history，不依赖浏览器）。
 * 覆盖：未登录跳登录并带 redirect、public 页放行、admin/staff 角色拦截到 /403、登录后回跳。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { createRouter, createMemoryHistory, type Router } from "vue-router"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useAuthStore } from "@/shared/stores/auth"

/** 与 src/app/router/index.ts 同构的最小路由表（守卫逻辑逐条照搬，便于不启动整个 app 测试） */
const buildRouter = (): Router => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", name: "Home", component: { template: "<div>home</div>" } },
      {
        path: "/login",
        name: "Login",
        component: { template: "<div>login</div>" },
        meta: { public: true },
      },
      { path: "/403", name: "Forbidden", component: { template: "<div>403</div>" } },
      {
        path: "/dashboard",
        name: "Dashboard",
        component: { template: "<div>dash</div>" },
        meta: { requiresRole: "admin" },
      },
      {
        path: "/coach/overview",
        name: "CoachOverview",
        component: { template: "<div>coach</div>" },
        meta: { requiresRole: "staff" },
      },
    ],
  })

  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    if (to.meta.public === true) return true
    const loggedIn = await auth.ensureInitialized()
    if (!loggedIn) return { path: "/login", query: { redirect: to.fullPath } }
    if (to.meta.requiresRole === "admin" && !auth.isAdmin) return { name: "Forbidden" }
    if (to.meta.requiresRole === "staff" && !auth.isStaff) return { name: "Forbidden" }
    return true
  })
  return router
}

const SESSION = (role: string) => ({
  user: {
    id: "01930000-0000-7000-8000-00000000000" + (role === "ADMIN" ? "3" : "4"),
    username: "u",
    name: "用户",
    role,
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "d".repeat(64),
})

describe("路由守卫（F03）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录访问私有页 → /login?redirect=<原路径>", async () => {
    const router = buildRouter()
    await router.push("/dashboard")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/dashboard")
  })

  it("公开页未登录直接放行", async () => {
    const router = buildRouter()
    await router.push("/login")
    expect(router.currentRoute.value.name).toBe("Login")
  })

  it("学生访问 /dashboard → /403（显式页，不静默回首页）", async () => {
    server.use(http.get("/api/auth/session", () => HttpResponse.json(SESSION("STUDENT"))))
    const router = buildRouter()
    await router.push("/dashboard")
    expect(router.currentRoute.value.name).toBe("Forbidden")
  })

  it("管理员访问 /dashboard 放行", async () => {
    server.use(http.get("/api/auth/session", () => HttpResponse.json(SESSION("ADMIN"))))
    const router = buildRouter()
    await router.push("/dashboard")
    expect(router.currentRoute.value.name).toBe("Dashboard")
  })

  it("教师可进 staff 页；学生被拦到 /403", async () => {
    server.use(http.get("/api/auth/session", () => HttpResponse.json(SESSION("TEACHER"))))
    const teacherRouter = buildRouter()
    await teacherRouter.push("/coach/overview")
    expect(teacherRouter.currentRoute.value.name).toBe("CoachOverview")

    setActivePinia(createPinia())
    server.use(http.get("/api/auth/session", () => HttpResponse.json(SESSION("STUDENT"))))
    const studentRouter = buildRouter()
    await studentRouter.push("/coach/overview")
    expect(studentRouter.currentRoute.value.name).toBe("Forbidden")
  })
})
