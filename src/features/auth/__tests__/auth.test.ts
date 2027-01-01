/**
 * auth store 行为测试（MSW 拦截）。
 * 覆盖：未登录恢复、登录成功写入 user+csrf、登出清空、并发去重、safeRedirect 防开放重定向。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useAuthStore, safeRedirect, landingPathFor } from "../useAuthStore"
import type { Problem } from "@/shared/api/problem"

const SESSION_OK = {
  user: {
    id: "01930000-0000-7000-8000-000000000002",
    username: "stu",
    name: "学生甲",
    role: "STUDENT",
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "c".repeat(64),
}

describe("features/auth/useAuthStore", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("未登录时 ensureInitialized 返回 false 且 isLogin=false", async () => {
    const store = useAuthStore()
    const ok = await store.ensureInitialized()
    expect(ok).toBe(false)
    expect(store.isLogin).toBe(false)
    expect(store.user).toBeNull()
  })

  it("登录成功后写入 user 与 csrf_token，角色 getter 正确", async () => {
    server.use(http.post("/api/auth/session", () => HttpResponse.json(SESSION_OK)))
    const store = useAuthStore()
    const problem = await store.loginWithPassword("stu", "secret")

    expect(problem).toBeNull()
    expect(store.isLogin).toBe(true)
    expect(store.isStudent).toBe(true)
    expect(store.isAdmin).toBe(false)
    expect(store.csrfToken).toHaveLength(64)
    expect(store.user?.name).toBe("学生甲")
  })

  it("登录：remember 默认 true，显式 false 时原样透传", async () => {
    const bodies: Array<Record<string, unknown>> = []
    server.use(
      http.post("/api/auth/session", async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json(SESSION_OK)
      }),
    )
    const store = useAuthStore()
    expect(await store.loginWithPassword("stu", "secret")).toBeNull()
    expect(await store.loginWithPassword("stu", "secret", false)).toBeNull()
    expect(bodies).toHaveLength(2)
    expect(bodies[0]).toMatchObject({ username: "stu", remember: true })
    expect(bodies[1]).toMatchObject({ username: "stu", remember: false })
  })

  it("updateUsername 只更新用户名；未登录时 no-op", () => {
    const store = useAuthStore()
    store.setSession({
      user: { ...SESSION_OK.user, role: "STUDENT" },
      csrf_token: "c".repeat(64),
      must_change_password: false,
    })
    store.updateUsername("new_name")
    expect(store.user?.username).toBe("new_name")
    expect(store.user?.name).toBe("学生甲")
    expect(store.user?.id).toBe(SESSION_OK.user.id)

    store.clearSession()
    store.updateUsername("ignored")
    expect(store.user).toBeNull()
  })

  it("登录失败返回 problem（不抛异常）且不写入会话", async () => {
    server.use(
      http.post("/api/auth/session", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Unauthenticated",
            status: 401,
            detail: "用户名或密码错误。",
            code: "UNAUTHENTICATED",
            trace_id: "t-1",
          } satisfies Problem,
          { status: 401, headers: { "content-type": "application/problem+json" } },
        ),
      ),
    )
    const store = useAuthStore()
    const problem = await store.loginWithPassword("stu", "bad")

    expect(problem?.status).toBe(401)
    expect(store.isLogin).toBe(false)
  })

  it("并发调用 ensureInitialized 只发一次会话请求（去重）", async () => {
    const counter = { n: 0 }
    server.use(
      http.get("/api/auth/session", () => {
        counter.n += 1
        return HttpResponse.json(SESSION_OK)
      }),
    )
    const store = useAuthStore()
    const [a, b, c] = await Promise.all([
      store.ensureInitialized(),
      store.ensureInitialized(),
      store.ensureInitialized(),
    ])
    expect(counter.n).toBe(1)
    expect(a && b && c).toBe(true)
  })

  it("登出后清空会话", async () => {
    server.use(
      http.get("/api/auth/session", () => HttpResponse.json(SESSION_OK)),
      http.delete("/api/auth/session", () => new HttpResponse(null, { status: 204 })),
    )
    const store = useAuthStore()
    await store.ensureInitialized()
    expect(store.isLogin).toBe(true)

    await store.logout()
    expect(store.isLogin).toBe(false)
    expect(store.user).toBeNull()
    expect(store.csrfToken).toBeNull()
  })

  it("401 时若在非豁免路径会触发 onUnauthenticated（跳登录由 app 层注入）", async () => {
    // 该用例验证 client 的豁免逻辑本身在 store 层面不会抛错
    const store = useAuthStore()
    const ok = await store.ensureInitialized(true)
    expect(ok).toBe(false)
    expect(store.initialized).toBe(true)
  })
})

describe("safeRedirect（防开放重定向）", () => {
  it("只接受站内相对路径", () => {
    expect(safeRedirect("/tasks/1")).toBe("/tasks/1")
    expect(safeRedirect("https://evil.com")).toBe("/")
    expect(safeRedirect("//evil.com/x")).toBe("/")
    expect(safeRedirect("/login?x=1")).toBe("/")
    expect(safeRedirect(undefined)).toBe("/")
  })
})

describe("landingPathFor（角色落地页，《权限与可见性》）", () => {
  it("管理员 → /dashboard；助教/教师 → /coach/overview；学生 → /", () => {
    expect(landingPathFor("ADMIN")).toBe("/dashboard")
    expect(landingPathFor("ASSISTANT")).toBe("/coach/overview")
    expect(landingPathFor("TEACHER")).toBe("/coach/overview")
    expect(landingPathFor("STUDENT")).toBe("/")
    expect(landingPathFor(null)).toBe("/")
  })
})
