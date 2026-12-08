/**
 * MSW handlers（F02 的最小契约集）：
 * - GET  /api/auth/session → 默认 401 problem（未登录）
 * - POST /api/auth/session → 200 + user + csrf_token
 * - 其余请求默认不拦截（onUnhandledRequest: "error" 会让用例显式声明）
 * 单个用例可用 server.use(...) 覆盖。
 */
import { http, HttpResponse } from "msw"
import type { Problem } from "@/shared/api/problem"

export const PROBLEM_401: Problem = {
  type: "about:blank",
  title: "Unauthenticated",
  status: 401,
  detail: "请先登录。",
  instance: "/api/auth/session",
  code: "UNAUTHENTICATED",
  trace_id: "trace-401",
}

export const SESSION_PAYLOAD = {
  user: {
    id: "01930000-0000-7000-8000-000000000001",
    username: "dev_user",
    name: "开发用户",
    role: "STUDENT",
    student_id: null,
    avatar_url: "",
  },
  csrf_token: "a".repeat(64),
}

export const handlers = [
  http.get("/api/auth/session", () =>
    HttpResponse.json(PROBLEM_401, {
      status: 401,
      headers: { "content-type": "application/problem+json", "x-request-id": "trace-401" },
    }),
  ),
  http.post("/api/auth/session", async ({ request }) => {
    const body = (await request.json()) as { username?: string; password?: string }
    if (!body?.username || !body?.password) {
      return HttpResponse.json(
        {
          type: "about:blank",
          title: "Invalid argument",
          status: 400,
          detail: "用户名和密码不能为空。",
          code: "INVALID_ARGUMENT",
          trace_id: "trace-400",
        } satisfies Problem,
        { status: 400, headers: { "content-type": "application/problem+json" } },
      )
    }
    return HttpResponse.json(SESSION_PAYLOAD, {
      status: 200,
      headers: { "x-request-id": "trace-200" },
    })
  }),
  http.delete("/api/auth/session", () => new HttpResponse(null, { status: 204 })),
]
