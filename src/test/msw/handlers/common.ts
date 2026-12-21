import { HttpResponse } from "msw"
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

/** problem+json 响应构造器（测试用） */
export const problemResponse = (status: number, code: string, detail: string) =>
  HttpResponse.json(
    {
      type: "about:blank",
      title: code,
      status,
      detail,
      code,
      trace_id: "trace-" + status,
    } satisfies Problem,
    {
      status,
      headers: { "content-type": "application/problem+json", "x-request-id": "trace-" + status },
    },
  )
