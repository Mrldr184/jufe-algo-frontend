/**
 * 资料页传输层（独立验证）：用户详情、修改用户名、用户所属团队。
 *
 * 期望来源：private.yaml 的 getUser / patchUser / getUserTeam 与 《权限与可见性》：
 * - UserDetail 无邮箱，班级为 ClassRef | null；
 * - PATCH 本人只改 username（body 里不应出现 name/email/student_id）；
 * - team 接口有队返回对象、无队 team:null、用户不存在 404。
 * 只锁请求与数据语义，不锁 DOM / 文案。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { USER_DETAIL, USER_TEAM, problemResponse, userTeamResponse } from "@/test/msw/handlers"
import { fetchUser, getUserTeam, updateUsername } from "../api"

describe("用户详情（GET /api/users/{id}）", () => {
  it("按 id 取详情：班级 null 原样返回，不伪造空班级对象", async () => {
    let requestedPath = ""
    server.use(
      http.get("/api/users/:id", ({ request }) => {
        requestedPath = new URL(request.url).pathname
        return HttpResponse.json({ ...USER_DETAIL, admin_class: null, elective_class: null })
      }),
    )
    const result = await fetchUser(USER_DETAIL.id)

    expect(requestedPath).toBe("/api/users/" + USER_DETAIL.id)
    expect(result.problem).toBeNull()
    expect(result.data?.admin_class).toBeNull()
    expect(result.data?.elective_class).toBeNull()
    expect(result.data?.student_id).toBe(USER_DETAIL.student_id)
  })

  it("404 / 403 的 problem 原样透出", async () => {
    const cases = [
      { status: 404, code: "NOT_FOUND" },
      { status: 403, code: "PERMISSION_DENIED" },
    ] as const
    for (const item of cases) {
      server.use(
        http.get("/api/users/:id", () => problemResponse(item.status, item.code, "请求失败原因")),
      )
      const result = await fetchUser(USER_DETAIL.id)
      expect(result.data).toBeNull()
      expect(result.problem?.status).toBe(item.status)
      expect(result.problem?.code).toBe(item.code)
      expect(result.problem?.detail).toBe("请求失败原因")
    }
  })
})

describe("修改用户名（PATCH /api/users/{id}）", () => {
  it("只提交 username；返回的最新详情原样带回", async () => {
    let method = ""
    let body: Record<string, unknown> | null = null
    server.use(
      http.patch("/api/users/:id", async ({ request }) => {
        method = request.method
        body = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...USER_DETAIL, username: "new_name" })
      }),
    )
    const result = await updateUsername(USER_DETAIL.id, "new_name")

    expect(method).toBe("PATCH")
    expect(body).toEqual({ username: "new_name" })
    expect(result.problem).toBeNull()
    expect(result.data?.username).toBe("new_name")
    expect(result.data?.name).toBe(USER_DETAIL.name)
  })

  it("409 占用 / 422 非法：problem 的 status、code、detail 原样返回", async () => {
    const cases = [
      { status: 409, code: "ALREADY_EXISTS", detail: "该用户名已被占用。" },
      { status: 422, code: "UNPROCESSABLE", detail: "用户名格式不合法。" },
    ] as const
    for (const item of cases) {
      server.use(
        http.patch("/api/users/:id", () => problemResponse(item.status, item.code, item.detail)),
      )
      const result = await updateUsername(USER_DETAIL.id, "candidate")
      expect(result.data).toBeNull()
      expect(result.problem?.status).toBe(item.status)
      expect(result.problem?.code).toBe(item.code)
      expect(result.problem?.detail).toBe(item.detail)
    }
  })
})

describe("用户所属团队（GET /api/users/{id}/team）", () => {
  it("有队：队名/角色/加入时间原样带回", async () => {
    let requestedPath = ""
    server.use(
      http.get("/api/users/:id/team", ({ request }) => {
        requestedPath = new URL(request.url).pathname
        return HttpResponse.json(userTeamResponse())
      }),
    )
    const result = await getUserTeam(USER_DETAIL.id)

    expect(requestedPath).toBe("/api/users/" + USER_DETAIL.id + "/team")
    expect(result.problem).toBeNull()
    expect(result.data?.team).toEqual(USER_TEAM)
  })

  it("无队：team 为 null，不是错误", async () => {
    server.use(http.get("/api/users/:id/team", () => HttpResponse.json({ team: null })))
    const result = await getUserTeam(USER_DETAIL.id)

    expect(result.problem).toBeNull()
    expect(result.data?.team).toBeNull()
  })

  it("404：problem 原样返回（不伪装成空队）", async () => {
    server.use(
      http.get("/api/users/:id/team", () =>
        problemResponse(404, "NOT_FOUND", "用户不存在或已被删除。"),
      ),
    )
    const result = await getUserTeam(USER_DETAIL.id)

    expect(result.data).toBeNull()
    expect(result.problem?.status).toBe(404)
    expect(result.problem?.code).toBe("NOT_FOUND")
  })
})
