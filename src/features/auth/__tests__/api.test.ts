/**
 * 会话传输：features/auth/api.ts 对 /api/auth/session 的三条调用，经 MSW 锁 HTTP → ApiResult 的解读。
 * 结果怎么用（401 是未登录还是凭证错误、要不要提示）是 store 的事，在 shared/stores/__tests__ 锁。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, SESSION_PAYLOAD } from "@/test/msw/handlers"
import { installAuthClientHooks } from "@/shared/stores/auth"
import { createSession, deleteSession, sessionApi } from "../api"

describe("features/auth/api 会话传输", () => {
  // CSRF / 401 钩子会读 auth store，写请求前要有活动 pinia（与 main.ts 的装配一致）
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("登录成功：POST /api/auth/session 返回会话数据，problem 为 null", async () => {
    const bodies: Array<Record<string, unknown>> = []
    server.use(
      http.post("/api/auth/session", async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return HttpResponse.json(SESSION_PAYLOAD)
      }),
    )

    const result = await createSession("dev_user", "fixture-password", true)

    expect(result.problem).toBeNull()
    expect(result.data?.user.id).toBe(SESSION_PAYLOAD.user.id)
    expect(result.data?.csrf_token).toBe(SESSION_PAYLOAD.csrf_token)
    expect(bodies).toEqual([{ username: "dev_user", password: "fixture-password", remember: true }])
  })

  it("登录 401：返回 problem 且 data 为 null；登录接口自身豁免 401 跳登录", async () => {
    const navigate = vi.fn()
    installAuthClientHooks(navigate)
    server.use(
      http.post("/api/auth/session", () =>
        problemResponse(401, "UNAUTHENTICATED", "用户名或密码错误。"),
      ),
    )

    const result = await createSession("dev_user", "wrong-password", false)

    expect(result.data).toBeNull()
    expect(result.problem).toMatchObject({
      status: 401,
      code: "UNAUTHENTICATED",
      detail: "用户名或密码错误。",
    })
    expect(navigate).not.toHaveBeenCalled()
  })

  it("登出：204 与 401 都不抛，分别给出 problem=null 与 problem", async () => {
    const ok = await deleteSession()
    expect(ok).toEqual({ data: null, problem: null })

    server.use(
      http.delete("/api/auth/session", () => problemResponse(401, "UNAUTHENTICATED", "请先登录。")),
    )
    await expect(sessionApi.deleteSession()).resolves.toMatchObject({
      data: null,
      problem: { status: 401 },
    })
  })
})
