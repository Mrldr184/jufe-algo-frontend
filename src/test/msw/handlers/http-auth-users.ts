import { http, HttpResponse } from "msw"
import type { Problem } from "@/shared/api/problem"
import { PROBLEM_401, SESSION_PAYLOAD, problemResponse } from "./common"
import { CLAIMED_USER, TEACHER_USER, USER_DETAIL, userTeamResponse } from "./users"

export const authUsersHandlers = [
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

  // ---- W2-16 / W2-17 端点（默认 happy path；单测用 server.use 覆盖失败路径）----
  http.post("/api/auth/claim-registrations", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.student_id || String(body.student_id).length !== 10) {
      return problemResponse(400, "INVALID_ARGUMENT", "学号必须为 10 位数字。")
    }
    return HttpResponse.json(CLAIMED_USER, { status: 201 })
  }),
  http.post("/api/auth/teacher-registrations", async ({ request }) => {
    const body = (await request.json()) as Record<string, unknown>
    if (!body?.invite_code) {
      return problemResponse(400, "INVALID_ARGUMENT", "邀请码无效。")
    }
    return HttpResponse.json(TEACHER_USER, { status: 201 })
  }),
  http.patch("/api/auth/password", () => new HttpResponse(null, { status: 204 })),
  http.get("/api/users/:id/team", () => HttpResponse.json(userTeamResponse())),
  http.get("/api/users/:id", ({ params }) => {
    if (params.id === "missing") {
      return problemResponse(404, "NOT_FOUND", "用户不存在。")
    }
    return HttpResponse.json(USER_DETAIL)
  }),
  http.patch("/api/users/:id", () => HttpResponse.json({ ...USER_DETAIL, username: "new_name" })),
]
