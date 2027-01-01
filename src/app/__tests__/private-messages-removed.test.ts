/**
 * 私信（conversations / messages）整块下线后的用户可见面：
 * 侧栏没有入口，旧链接 redirect 回主页，壳不再有未读徽标。
 *
 * 期望来源：产品决定「私信从前端整体下线」（后端接口 deprecated 过渡保留，见 t21 契约）；
 * 路由/菜单以 src/app/router/index.ts 与 src/app/nav.ts 为准（AGENTS §3.2）。不锁 DOM/文案。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, type Router } from "vue-router"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { createAppRouter } from "@/app/router"
import { NAV_SECTIONS, navRouteTargets, type NavContext } from "@/app/nav"

const buildRouter = (): Router => createAppRouter(createMemoryHistory())

const SESSION = (role: string) => ({
  user: {
    id: "01930000-0000-7000-8000-0000000000" + (role === "ADMIN" ? "31" : "41"),
    username: "u",
    name: "用户",
    role,
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "d".repeat(64),
  must_change_password: false,
})

const mockSession = (role: string): void => {
  server.use(http.get("/api/auth/session", () => json(SESSION(role))))
}

const NAV_CONTEXTS: NavContext[] = [
  { isLogin: false, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: true, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: true },
]

describe("私信入口与未读徽标", () => {
  it("任何角色的菜单目标都不含 /messages", () => {
    for (const context of NAV_CONTEXTS) {
      expect(navRouteTargets(context), JSON.stringify(context)).not.toContain("/messages")
    }
  })

  it("导航分组不再声明未读合计徽标（唯一未读来源已下线）", () => {
    const withBadge = NAV_SECTIONS.filter((section) => (section as { badge?: string }).badge)
    expect(withBadge).toEqual([])
  })
})

describe("旧链接 redirect 回主页", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("学生访问 /messages → 主页", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/messages")
    expect(router.currentRoute.value.name).toBe("Home")
    expect(router.currentRoute.value.path).toBe("/")
  })

  it("学生访问 /messages/<会话 id>（带 peer 查询串）→ 主页", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push({
      path: "/messages/01930000-0000-7000-8000-000000000501",
      query: { peer: "01930000-0000-7000-8000-000000000502" },
    })
    expect(router.currentRoute.value.name).toBe("Home")
    expect(router.currentRoute.value.path).toBe("/")
  })

  it("未登录访问 /messages → 登录页，redirect 指向主页", async () => {
    const router = buildRouter()
    await router.push("/messages")
    expect(router.currentRoute.value.name).toBe("Login")
    expect(router.currentRoute.value.query.redirect).toBe("/")
  })
})
