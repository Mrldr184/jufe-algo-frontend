/**
 * 消息中心（群发 / 未读通知页）下线后的用户可见面：
 * 旧路径没有空白页（重定向到公告），侧栏任何角色都没有入口，公告的 staff 守卫不变。
 *
 * 期望来源：产品决定「群发从前端整体下线，公告保留」（私信随后也整块下线）；路由/菜单以
 * src/app/router/index.ts 与 src/app/nav.ts 为准（AGENTS §3.2）。不锁 DOM/文案。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, type Router } from "vue-router"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { createAppRouter } from "@/app/router"
import { NAV_SECTIONS, navRouteTargets, visibleNavSections, type NavContext } from "@/app/nav"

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

describe("侧栏不再暴露消息中心/群发入口", () => {
  it("任何角色的菜单目标都不含 /messages/notifications 与 /broadcasts/*", () => {
    for (const context of NAV_CONTEXTS) {
      const targets = navRouteTargets(context)
      expect(targets.some((target) => target.startsWith("/messages/notifications"))).toBe(false)
      expect(targets.some((target) => target.startsWith("/broadcasts"))).toBe(false)
    }
  })

  it("未读徽标只剩 task/team（群发与私信下线后已无未读来源）", () => {
    const badges = new Set<string>()
    for (const section of NAV_SECTIONS) {
      for (const item of section.items) {
        if (item.badge) badges.add(item.badge)
      }
    }
    expect([...badges].sort()).toEqual(["task", "team"])
  })

  it("公告入口保留（私信随后也整块下线）", () => {
    const adminContext = NAV_CONTEXTS[4]!
    const sections = visibleNavSections(adminContext)
    const labels = sections.flatMap((section) => section.items.map((item) => item.route))
    expect(labels).toContain("/bulletins")
    expect(labels).not.toContain("/messages")
  })
})

describe("旧链接重定向到公告，不留空白页", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("学生访问 /messages/notifications → 公告列表", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/messages/notifications")
    expect(router.currentRoute.value.name).toBe("BulletinList")
    expect(router.currentRoute.value.path).toBe("/bulletins")
  })

  it("教师访问 /broadcasts/new → 发布公告", async () => {
    mockSession("TEACHER")
    const router = buildRouter()
    await router.push("/broadcasts/new")
    expect(router.currentRoute.value.name).toBe("BulletinNew")
    expect(router.currentRoute.value.path).toBe("/bulletins/new")
  })

  it("学生访问 /broadcasts/new → /403（发布公告仍是 staff 能力）", async () => {
    mockSession("STUDENT")
    const router = buildRouter()
    await router.push("/broadcasts/new")
    expect(router.currentRoute.value.name).toBe("Forbidden")
    expect(router.currentRoute.value.query.reason).toBe("staff")
  })
})
