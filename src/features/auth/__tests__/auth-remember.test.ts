/**
 * 登录「记住我」：前端只负责提交参数与处理 401（持久 Cookie 语义由后端保证）。
 *
 * 契约来源：public.yaml#LoginRequest.remember（可选，默认 false）；ADR-030 + 登录页需求
 * （默认勾选 true）。断言请求体、会话状态与 401 后的行为，不断言 DOM 与文案。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, SESSION_PAYLOAD } from "@/test/msw/handlers"
import { installAuthClientHooks, useAuthStore } from "../useAuthStore"

interface LoginBody {
  username?: string
  password?: string
  remember?: boolean
}

/** 捕获一次登录请求体；返回 200 会话或指定错误。 */
const captureLogin = () => {
  const bodies: LoginBody[] = []
  server.use(
    http.post("/api/auth/session", async ({ request }) => {
      bodies.push((await request.json()) as LoginBody)
      return HttpResponse.json(SESSION_PAYLOAD)
    }),
  )
  return bodies
}

describe("登录提交参数（remember）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("默认（未传参）按「记住我」提交 remember=true", async () => {
    const bodies = captureLogin()
    const store = useAuthStore()

    const problem = await store.loginWithPassword("dev_user", "fixture-password")

    expect(problem).toBeNull()
    expect(bodies).toHaveLength(1)
    expect(bodies[0]).toEqual({
      username: "dev_user",
      password: "fixture-password",
      remember: true,
    })
    expect(store.isLogin).toBe(true)
    expect(store.user?.id).toBe(SESSION_PAYLOAD.user.id)
    expect(store.csrfToken).toBe(SESSION_PAYLOAD.csrf_token)
  })

  it("显式 remember=false：原样提交 false（公用电脑走会话 Cookie）", async () => {
    const bodies = captureLogin()
    const store = useAuthStore()

    await store.loginWithPassword("dev_user", "fixture-password", false)

    expect(bodies[0]?.remember).toBe(false)
  })

  it("成功登录清除上一次失败的 lastError", async () => {
    const bodies = captureLogin()
    const store = useAuthStore()
    await store.loginWithPassword("dev_user", "fixture-password")
    expect(store.lastError).toBeNull()

    // 同一会话里再次登录成功不应留下旧错误（本次场景：此前探测失败）。
    store.lastError = { status: 500, code: "INTERNAL", detail: "旧的错误" } as never
    await store.loginWithPassword("dev_user", "fixture-password")
    expect(bodies.length).toBe(2)
    expect(store.lastError).toBeNull()
  })
})

describe("登录 401 之后", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    server.resetHandlers()
  })

  it("凭证错误：返回 problem、保持匿名、不跳登录页（登录接口自身豁免 401 跳转）", async () => {
    const navigate = vi.fn()
    installAuthClientHooks(navigate)
    server.use(
      http.post("/api/auth/session", () =>
        problemResponse(401, "UNAUTHENTICATED", "用户名或密码错误。"),
      ),
    )
    const store = useAuthStore()

    const problem = await store.loginWithPassword("dev_user", "wrong-password", false)

    expect(problem?.status).toBe(401)
    expect(problem?.code).toBe("UNAUTHENTICATED")
    expect(problem?.detail).toBe("用户名或密码错误。")
    expect(store.isLogin).toBe(false)
    expect(store.user).toBeNull()
    expect(store.csrfToken).toBeNull()
    expect(store.loading).toBe(false)
    expect(navigate).not.toHaveBeenCalled()
    // 失败不缓存：下一次仍会真正发起请求（可重试）。
    const retried = captureLogin()
    const success = await store.loginWithPassword("dev_user", "fixture-password")
    expect(success).toBeNull()
    expect(retried).toHaveLength(1)
    expect(store.isLogin).toBe(true)
  })
})
