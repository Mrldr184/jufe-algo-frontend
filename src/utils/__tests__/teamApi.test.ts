import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), logApiError: vi.fn() }))

vi.mock("../http", () => ({
  httpClient: { get: mocks.get, post: mocks.post },
  logApiError: mocks.logApiError,
}))

const { default: API } = await import("../api")

const ok = (data: unknown) => ({ status: 200, data })

describe("API.user.team 申请制契约（openapi Team）", () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.post.mockReset()
    mocks.logApiError.mockReset()
  })

  it("list 使用 keyword/page/pageSize 并解析扁平响应", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        message: "获取团队列表成功",
        page: 2,
        pageSize: 10,
        total: 12,
        list: [{ id: 3, name: "A 队", members: 4, myStatus: "none" }],
      }),
    )
    const response = await API.user.team.list({ keyword: " A ", page: 2, pageSize: 10 })
    expect(mocks.get).toHaveBeenCalledWith("/api/user/team/list", {
      params: { page: 2, pageSize: 10, keyword: "A" },
    })
    expect(response.success).toBe(true)
    expect(response.data.page).toBe(2)
    expect(response.data.total).toBe(12)
    expect(response.data.list[0]?.name).toBe("A 队")
  })

  it("detail 请求 id query 并补齐缺失字段默认值", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        team: { id: 5, name: "B 队", status: "active", members: 2 },
        members: [],
        stats: { weekAc: 3, avgAc: 5, activeMembers: 1, totalAc: 10, members: 2 },
        myStatus: "applied",
      }),
    )
    const response = await API.user.team.detail(5)
    expect(mocks.get).toHaveBeenCalledWith("/api/user/team/detail", { params: { id: 5 } })
    expect(response.data.team.name).toBe("B 队")
    expect(response.data.myApplication).toBeNull()
    expect(response.data.pendingApplications).toEqual([])
    expect(response.data.pendingCount).toBe(0)
  })

  it("my 未加入团队时 team 为 null、计数归零", async () => {
    mocks.get.mockResolvedValue(
      ok({ code: 0, message: "获取我的团队成功", applications: [], pendingReviewCount: 0 }),
    )
    const response = await API.user.team.my()
    expect(response.success).toBe(true)
    expect(response.data.team).toBeNull()
    expect(response.data.myRole).toBe("")
    expect(response.data.unreadResults).toBe(0)
    expect(response.data.stats.weekAc).toBe(0)
  })

  it("badge 解析组长待审批 / 学生未读", async () => {
    mocks.get.mockResolvedValue(ok({ code: 0, count: 2, pendingReview: 2, unreadResults: 0 }))
    const response = await API.user.team.badge()
    expect(mocks.get).toHaveBeenCalledWith("/api/user/team/badge")
    expect(response.data.count).toBe(2)
    expect(response.data.pendingReview).toBe(2)
  })

  it("applicationsViewed 默认清全部未读", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, updated: 3, unreadCount: 0 }))
    const response = await API.user.team.applicationsViewed()
    expect(mocks.post).toHaveBeenCalledWith("/api/user/team/applications/viewed", {
      applicationIds: [],
    })
    expect(response.data.updated).toBe(3)
  })

  it("create / review / disband 请求体字段与 openapi 一致", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, teamId: 9, name: "C 队" }))
    const created = await API.user.team.create({ name: " C 队 ", intro: " hi " })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/team/create", {
      name: "C 队",
      intro: "hi",
    })
    expect(created.data.teamId).toBe(9)

    mocks.post.mockResolvedValue(ok({ code: 0, applicationId: 4, status: "approved" }))
    const reviewed = await API.user.team.review({ applicationId: 4, approve: true })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/team/apply/review", {
      applicationId: 4,
      approve: true,
    })
    expect(reviewed.data.status).toBe("approved")

    mocks.post.mockResolvedValue(ok({ code: 0, message: "团队已解散" }))
    const disbanded = await API.user.team.disband({ teamId: 9, confirmName: "C 队" })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/team/disband", {
      teamId: 9,
      confirmName: "C 队",
    })
    expect(disbanded.success).toBe(true)
  })

  it("update 只提交传入字段（未传不改）", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, message: "团队资料已更新" }))
    await API.user.team.update({ teamId: 3, announcement: " 周六训练 " })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/team/update", {
      teamId: 3,
      announcement: "周六训练",
    })
  })

  it("业务失败（code 非 0）透传后端 message", async () => {
    mocks.post.mockResolvedValue(ok({ code: 409, message: "团队已满员" }))
    const response = await API.user.team.apply({ teamId: 1 })
    expect(response.success).toBe(false)
    expect(response.message).toBe("团队已满员")
  })

  it("管理员治理接口走 admin 路径", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, message: "团队已强制解散" }))
    await API.admin.team.disband({ teamId: 1, confirmName: "A 队" })
    expect(mocks.post).toHaveBeenCalledWith("/api/user/admin/team/disband", {
      teamId: 1,
      confirmName: "A 队",
    })

    mocks.get.mockResolvedValue(ok({ code: 0, page: 1, pageSize: 20, total: 0, list: [] }))
    await API.admin.team.list({ keyword: "A" })
    expect(mocks.get).toHaveBeenCalledWith("/api/user/admin/team/list", {
      params: { page: 1, pageSize: 20, keyword: "A" },
    })
  })
})
