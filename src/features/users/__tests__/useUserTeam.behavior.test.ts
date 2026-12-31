/**
 * 资料页团队归属状态：只锁数据语义，不锁组件结构。
 *
 * 期望来自 private.yaml getUserTeam：有队 / 无队（team:null 是正常空态）/ 404 与 500 都算错误；
 * 没有 userId 时不发请求。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { USER_TEAM, problemResponse, userTeamResponse } from "@/test/msw/handlers"
import { useUserTeam } from "../useUserTeam"

const USER_ID = "01930000-0000-7000-8000-000000000101"

describe("useUserTeam 数据语义", () => {
  it("没有 userId：不发请求，状态为空且没有错误", async () => {
    let calls = 0
    server.use(
      http.get("/api/users/:id/team", () => {
        calls += 1
        return HttpResponse.json(userTeamResponse())
      }),
    )
    const state = useUserTeam()
    expect(state.loading.value).toBe(true)
    await state.load(null)
    await state.load(undefined)

    expect(calls).toBe(0)
    expect(state.team.value).toBeNull()
    expect(state.errorText.value).toBe("")
    expect(state.loading.value).toBe(false)
  })

  it("有队：team 原样写入；无队：team 为 null 且不算错误", async () => {
    server.use(http.get("/api/users/:id/team", () => HttpResponse.json(userTeamResponse())))
    const withTeam = useUserTeam()
    await withTeam.load(USER_ID)
    expect(withTeam.team.value?.id).toBe(USER_TEAM.id)
    expect(withTeam.team.value?.role).toBe(USER_TEAM.role)
    expect(withTeam.errorText.value).toBe("")

    server.use(http.get("/api/users/:id/team", () => HttpResponse.json({ team: null })))
    const withoutTeam = useUserTeam()
    await withoutTeam.load(USER_ID)
    expect(withoutTeam.team.value).toBeNull()
    expect(withoutTeam.errorText.value).toBe("")
  })

  it("500：记录错误并清空 team（不把失败当空队）", async () => {
    server.use(
      http.get("/api/users/:id/team", () => problemResponse(500, "INTERNAL", "团队服务暂时不可用")),
    )
    const state = useUserTeam()
    await state.load(USER_ID)

    expect(state.team.value).toBeNull()
    expect(state.errorText.value).toContain("团队服务暂时不可用")
  })

  it("404：按错误记录（用户可能已删），不是空态", async () => {
    server.use(
      http.get("/api/users/:id/team", () =>
        problemResponse(404, "NOT_FOUND", "用户不存在或已被删除。"),
      ),
    )
    const state = useUserTeam()
    await state.load(USER_ID)

    expect(state.team.value).toBeNull()
    expect(state.errorText.value).toContain("用户不存在或已被删除")
  })

  it("失败后重试成功：错误清空并显示 team", async () => {
    let calls = 0
    server.use(
      http.get("/api/users/:id/team", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "暂时失败")
        return HttpResponse.json(userTeamResponse())
      }),
    )
    const state = useUserTeam()
    await state.load(USER_ID)
    expect(state.errorText.value).not.toBe("")

    await state.load(USER_ID)
    expect(state.errorText.value).toBe("")
    expect(state.team.value?.name).toBe(USER_TEAM.name)
  })
})
