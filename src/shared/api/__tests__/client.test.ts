/**
 * F02：shared/api/client 的契约测试（MSW 拦截，不连后端）。
 * 覆盖：problem 解析、401 触发跳转、CSRF 头、trace_id 透传、非 problem 响应的兜底。
 */
import { describe, expect, it, vi } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { client, configureClient, problemOf } from "@/shared/api/client"
import { problemMessage, isUnauthenticated, type Problem } from "@/shared/api/problem"

const setupHooks = (overrides: Partial<Parameters<typeof configureClient>[0]> = {}) => {
  const hooks = {
    getCsrfToken: () => null as string | null,
    onUnauthenticated: vi.fn(),
    ...overrides,
  }
  configureClient(hooks)
  return hooks
}

describe("shared/api/client（problem / 401 / CSRF）", () => {
  it("私有路径 401 会解析 problem 并触发未登录回调", async () => {
    server.use(
      http.get("/api/users/me", () =>
        HttpResponse.json(
          {
            type: "about:blank",
            title: "Unauthenticated",
            status: 401,
            detail: "请先登录。",
            code: "UNAUTHENTICATED",
            trace_id: "trace-private-401",
          } satisfies Problem,
          {
            status: 401,
            headers: {
              "content-type": "application/problem+json",
              "x-request-id": "trace-private-401",
            },
          },
        ),
      ),
    )
    const hooks = setupHooks()
    const { data, response } = await client.GET("/api/users/me" as never)
    const problem = problemOf(response, data)

    expect(response.status).toBe(401)
    expect(problem).not.toBeNull()
    expect(problem?.code).toBe("UNAUTHENTICATED")
    expect(problem?.trace_id).toBe("trace-private-401")
    expect(isUnauthenticated(problem as Problem)).toBe(true)
    expect(hooks.onUnauthenticated).toHaveBeenCalledTimes(1)
  })

  it("/api/auth/session 的 401 不触发跳转（防登录死循环）", async () => {
    const hooks = setupHooks()
    const { data, response } = await client.GET("/api/auth/session")
    const problem = problemOf(response, data)
    expect(problem?.status).toBe(401)
    expect(hooks.onUnauthenticated).not.toHaveBeenCalled()
  })

  it("problem 的 message 优先用 detail（后端中文），而不是硬编码英文", async () => {
    setupHooks()
    const { data, response } = await client.GET("/api/auth/session")
    const problem = problemOf(response, data) as Problem
    expect(problemMessage(problem)).toBe("请先登录。")
  })

  it("非 problem 的 JSON 错误体走兜底，不抛异常、不丢 status", async () => {
    server.use(
      http.get("/api/probe-bad-body", () => HttpResponse.json({ oops: true }, { status: 500 })),
    )
    setupHooks()
    const { data, response } = await client.GET("/api/probe-bad-body" as never)
    const problem = problemOf(response, data) as Problem
    expect(response.status).toBe(500)
    expect(problem.code).toBe("INTERNAL")
    expect(problem.status).toBe(500)
  })

  it("非安全方法会带 X-CSRF-Token（双提交），GET 不带", async () => {
    const seen: Array<{ method: string; csrf: string | null }> = []
    server.use(
      http.get("/api/probe-csrf", ({ request }) => {
        seen.push({ method: "GET", csrf: request.headers.get("x-csrf-token") })
        return HttpResponse.json({ ok: true })
      }),
      http.post("/api/probe-csrf", ({ request }) => {
        seen.push({ method: "POST", csrf: request.headers.get("x-csrf-token") })
        return HttpResponse.json({ ok: true })
      }),
    )
    setupHooks({ getCsrfToken: () => "csrf-token-123" })

    await client.GET("/api/probe-csrf" as never)
    await client.POST("/api/probe-csrf" as never, { body: {} as never })

    expect(seen.find((s) => s.method === "GET")?.csrf).toBeNull()
    expect(seen.find((s) => s.method === "POST")?.csrf).toBe("csrf-token-123")
  })

  it("响应头 X-Request-ID 会传给 onTrace（前端日志可与后端串联）", async () => {
    const traces: string[] = []
    setupHooks({ onTrace: (traceId) => traces.push(traceId) })
    await client.GET("/api/auth/session")
    expect(traces).toContain("trace-401")
  })

  it("登录成功返回 user 与 csrf_token（契约形状）", async () => {
    server.use(
      http.post("/api/auth/session", () =>
        HttpResponse.json({
          user: {
            id: "01930000-0000-7000-8000-000000000001",
            username: "dev_user",
            name: "开发用户",
            role: "STUDENT",
            student_id: null,
            avatar_url: "",
          },
          csrf_token: "b".repeat(64),
        }),
      ),
    )
    setupHooks()
    const { data, response } = await client.POST("/api/auth/session", {
      body: { username: "dev_user", password: "secret" },
    })
    expect(response.status).toBe(200)
    expect(data?.user.role).toBe("STUDENT")
    expect(data?.csrf_token).toHaveLength(64)
  })
})
