/**
 * 登录「记住我」：前端只负责把 remember 透传给会话接口并处理 401（持久 Cookie 语义由后端保证）。
 *
 * 契约来源：public.yaml#LoginRequest.remember（可选，默认 false）；ADR-030 + 登录页需求
 * （默认勾选 true）。store 只认注入的 SessionApi，这里注入内存假实现；断言 store 传给接口的参数、
 * 会话状态与 401 后的行为，不断言 DOM 与文案。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import type { Problem } from "@/shared/api/problem"
import { SESSION_PAYLOAD } from "@/test/msw/handlers"
import {
  installAuthApi,
  installAuthClientHooks,
  useAuthStore,
  type SessionApi,
  type SessionPayload,
} from "../auth"

// MSW 夹具不带 must_change_password、role 被推断成 string，这里补成完整的领域类型。
const SESSION_OK: SessionPayload = {
  ...SESSION_PAYLOAD,
  must_change_password: false,
  user: { ...SESSION_PAYLOAD.user, role: "STUDENT" },
}

const PROBLEM_401: Problem = {
  type: "about:blank",
  title: "UNAUTHENTICATED",
  status: 401,
  detail: "用户名或密码错误。",
  code: "UNAUTHENTICATED",
  trace_id: "trace-401",
}

const createSession = vi.fn<SessionApi["createSession"]>()

const installFakeApi = () =>
  installAuthApi({
    createSession,
    getSession: async () => ({ data: null, problem: null }),
    deleteSession: async () => ({ data: null, problem: null }),
  })

describe("登录提交参数（remember）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    createSession.mockResolvedValue({ data: SESSION_OK, problem: null })
    installFakeApi()
  })

  it("默认（未传参）按「记住我」提交 remember=true", async () => {
    const store = useAuthStore()

    const problem = await store.loginWithPassword("dev_user", "fixture-password")

    expect(problem).toBeNull()
    expect(createSession).toHaveBeenCalledTimes(1)
    expect(createSession).toHaveBeenCalledWith("dev_user", "fixture-password", true)
    expect(store.isLogin).toBe(true)
    expect(store.user?.id).toBe(SESSION_PAYLOAD.user.id)
    expect(store.csrfToken).toBe(SESSION_PAYLOAD.csrf_token)
  })

  it("显式 remember=false：原样提交 false（公用电脑走会话 Cookie）", async () => {
    const store = useAuthStore()

    await store.loginWithPassword("dev_user", "fixture-password", false)

    expect(createSession).toHaveBeenCalledWith("dev_user", "fixture-password", false)
  })

  it("成功登录清除上一次失败的 lastError", async () => {
    const store = useAuthStore()
    await store.loginWithPassword("dev_user", "fixture-password")
    expect(store.lastError).toBeNull()

    // 同一会话里再次登录成功不应留下旧错误（本次场景：此前探测失败）。
    store.lastError = { status: 500, code: "INTERNAL", detail: "旧的错误" } as never
    await store.loginWithPassword("dev_user", "fixture-password")
    expect(createSession).toHaveBeenCalledTimes(2)
    expect(store.lastError).toBeNull()
  })
})

describe("登录 401 之后", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    createSession.mockResolvedValue({ data: SESSION_OK, problem: null })
    installFakeApi()
  })

  it("凭证错误：返回 problem、保持匿名、loading 复位、不触发跳登录钩子", async () => {
    const navigate = vi.fn()
    installAuthClientHooks(navigate)
    createSession.mockResolvedValueOnce({ data: null, problem: PROBLEM_401 })
    const store = useAuthStore()

    const problem = await store.loginWithPassword("dev_user", "wrong-password", false)

    expect(problem?.status).toBe(401)
    expect(problem?.code).toBe("UNAUTHENTICATED")
    expect(problem?.detail?.trim().length).toBeGreaterThan(0)
    expect(store.isLogin).toBe(false)
    expect(store.user).toBeNull()
    expect(store.csrfToken).toBeNull()
    expect(store.loading).toBe(false)
    expect(navigate).not.toHaveBeenCalled()
    // 失败不缓存：下一次仍会真正发起请求（可重试）。
    const success = await store.loginWithPassword("dev_user", "fixture-password")
    expect(success).toBeNull()
    expect(createSession).toHaveBeenCalledTimes(2)
    expect(store.isLogin).toBe(true)
  })
})
