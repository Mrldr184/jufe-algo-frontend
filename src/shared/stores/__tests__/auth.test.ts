/**
 * auth store 行为测试：store 只认注入的 SessionApi，这里注入内存假实现，锁 store 自己的语义
 * （状态迁移、problem 透传、并发去重、未注入即抛错）。HTTP → ApiResult 的传输由
 * features/auth/__tests__/api.test.ts 经 MSW 锁。
 * 覆盖：未登录恢复、登录成功写入 user+csrf、登出清空、并发去重、safeRedirect 防开放重定向。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import {
  installAuthApi,
  landingPathFor,
  safeRedirect,
  useAuthStore,
  type ApiResult,
  type SessionApi,
  type SessionPayload,
} from "../auth"
import type { Problem } from "@/shared/api/problem"

const SESSION_OK: SessionPayload = {
  user: {
    id: "01930000-0000-7000-8000-000000000002",
    username: "stu",
    name: "学生甲",
    role: "STUDENT",
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "c".repeat(64),
  must_change_password: false,
}

const PROBLEM_401: Problem = {
  type: "about:blank",
  title: "Unauthenticated",
  status: 401,
  detail: "用户名或密码错误。",
  code: "UNAUTHENTICATED",
  trace_id: "t-1",
}

/** 内存假实现：每个用例拿到全新的三个 mock，默认「探测 401 / 登录成功 / 登出成功」 */
const createFakeApi = () => ({
  createSession: vi.fn<SessionApi["createSession"]>(),
  getSession: vi.fn<SessionApi["getSession"]>(),
  deleteSession: vi.fn<SessionApi["deleteSession"]>(),
})

type FakeApi = ReturnType<typeof createFakeApi>

const okResult = <T>(data: T): ApiResult<T> => ({ data, problem: null })

let fake: FakeApi

describe("shared/stores/auth", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    fake = createFakeApi()
    fake.createSession.mockResolvedValue(okResult(SESSION_OK))
    fake.getSession.mockResolvedValue({ data: null, problem: PROBLEM_401 })
    fake.deleteSession.mockResolvedValue(okResult(null))
    installAuthApi(fake)
  })

  it("未登录时 ensureInitialized 返回 false 且 isLogin=false", async () => {
    const store = useAuthStore()
    const ok = await store.ensureInitialized()
    expect(ok).toBe(false)
    expect(store.isLogin).toBe(false)
    expect(store.user).toBeNull()
  })

  it("登录成功后写入 user 与 csrf_token，角色 getter 正确", async () => {
    const store = useAuthStore()
    const problem = await store.loginWithPassword("stu", "secret")

    expect(problem).toBeNull()
    expect(store.isLogin).toBe(true)
    expect(store.isStudent).toBe(true)
    expect(store.isAdmin).toBe(false)
    expect(store.csrfToken).toHaveLength(64)
    expect(store.user?.name).toBe(SESSION_OK.user?.name)
  })

  it("登录：remember 默认 true，显式 false 时原样透传给会话接口", async () => {
    const store = useAuthStore()
    expect(await store.loginWithPassword("stu", "secret")).toBeNull()
    expect(await store.loginWithPassword("stu", "secret", false)).toBeNull()
    expect(fake.createSession).toHaveBeenCalledTimes(2)
    expect(fake.createSession).toHaveBeenNthCalledWith(1, "stu", "secret", true)
    expect(fake.createSession).toHaveBeenNthCalledWith(2, "stu", "secret", false)
  })

  it("updateUsername 只更新用户名；未登录时 no-op", () => {
    const store = useAuthStore()
    store.setSession(SESSION_OK)
    store.updateUsername("new_name")
    expect(store.user?.username).toBe("new_name")
    expect(store.user?.name).toBe(SESSION_OK.user?.name)
    expect(store.user?.id).toBe(SESSION_OK.user.id)

    store.clearSession()
    store.updateUsername("ignored")
    expect(store.user).toBeNull()
  })

  it("登录失败返回 problem（不抛异常）且不写入会话", async () => {
    fake.createSession.mockResolvedValue({ data: null, problem: PROBLEM_401 })
    const store = useAuthStore()
    const problem = await store.loginWithPassword("stu", "bad")

    expect(problem?.status).toBe(401)
    expect(store.isLogin).toBe(false)
  })

  it("并发调用 ensureInitialized 只发一次会话请求（去重）", async () => {
    fake.getSession.mockImplementation(async () => okResult(SESSION_OK))
    const store = useAuthStore()
    const [a, b, c] = await Promise.all([
      store.ensureInitialized(),
      store.ensureInitialized(),
      store.ensureInitialized(),
    ])
    expect(fake.getSession).toHaveBeenCalledTimes(1)
    expect(a && b && c).toBe(true)
  })

  it("登出后清空会话", async () => {
    fake.getSession.mockResolvedValue(okResult(SESSION_OK))
    const store = useAuthStore()
    await store.ensureInitialized()
    expect(store.isLogin).toBe(true)

    await store.logout()
    expect(fake.deleteSession).toHaveBeenCalledTimes(1)
    expect(store.isLogin).toBe(false)
    expect(store.user).toBeNull()
    expect(store.csrfToken).toBeNull()
  })

  it("探测会话得到 401：记为未登录且 initialized=true，不当作错误", async () => {
    const store = useAuthStore()
    const ok = await store.ensureInitialized(true)
    expect(ok).toBe(false)
    expect(store.initialized).toBe(true)
    expect(store.lastError).toBeNull()
  })

  it("未注入会话接口就发请求：明确抛错，不改状态（组合根漏接线不静默）", async () => {
    vi.resetModules()
    const fresh = await import("../auth")
    const store = fresh.useAuthStore()

    await expect(store.ensureInitialized()).rejects.toThrow(/installAuthApi/)
    await expect(store.loginWithPassword("stu", "secret")).rejects.toThrow(/installAuthApi/)
    await expect(store.logout()).rejects.toThrow(/installAuthApi/)

    expect(store.loading).toBe(false)
    expect(store.initialized).toBe(false)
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
