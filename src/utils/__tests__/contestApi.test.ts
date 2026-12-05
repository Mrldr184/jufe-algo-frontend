import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), logApiError: vi.fn() }))

vi.mock("../http", () => ({
  httpClient: { get: mocks.get, post: mocks.post },
  logApiError: mocks.logApiError,
}))

const { default: API } = await import("../api")

const ok = (data: unknown) => ({ status: 200, data, headers: {} })

describe("比赛接口契约（F-3 / 10 §2.6）", () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.post.mockReset()
    mocks.logApiError.mockReset()
  })

  it("contest.calendar：默认 limit=20/offset=0，phase/platform 按需传参", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        message: "OK",
        data: {
          items: [
            {
              id: 12,
              platform: "CodeForces",
              platformContestId: "2217",
              title: "Codeforces Round 999 (Div. 2)",
              url: "https://codeforces.com/contest/2217",
              startAt: 1765000000,
              durationSeconds: 7200,
              endAt: 1765007200,
              ruleType: "CF",
              kind: "other",
              phase: "upcoming",
              source: "api",
            },
          ],
          total: 37,
          lastSyncedAt: 1764999000,
        },
      }),
    )
    const response = await API.core.contest.calendar({
      phase: "upcoming",
      limit: 20,
      offset: 0,
    })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/contest/calendar", {
      params: { limit: 20, offset: 0, phase: "upcoming" },
    })
    expect(response.success).toBe(true)
    expect(response.data.data.total).toBe(37)
    expect(response.data.data.lastSyncedAt).toBe(1764999000)
    const item = response.data.data.items[0]
    expect(item?.startAt).toBe(1765000000)
    expect(item?.endAt).toBe(1765007200)
    expect(item?.phase).toBe("upcoming")
    expect(item?.platformContestId).toBe("2217")
  })

  it("contest.calendar：platform CSV / from,to 透传，phase=all 不下发", async () => {
    mocks.get.mockResolvedValue(ok({ code: 0, data: { items: [], total: 0, lastSyncedAt: 0 } }))
    await API.core.contest.calendar({
      platform: "CodeForces,AtCoder",
      phase: "all",
      from: 1764900000,
      to: 1767600000,
      limit: 20,
      offset: 40,
    })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/contest/calendar", {
      params: {
        limit: 20,
        offset: 40,
        from: 1764900000,
        to: 1767600000,
        platform: "CodeForces,AtCoder",
      },
    })
  })

  it("contest.calendar：业务失败透传后端 message", async () => {
    mocks.get.mockResolvedValue(ok({ code: 400, message: "platform 非法", data: {} }))
    const response = await API.core.contest.calendar({ platform: "Unknown" })
    expect(response.success).toBe(false)
    expect(response.message).toContain("platform 非法")
  })

  it("contest.list：保留 timeRaw 原始秒级时间戳与格式化 time", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: "0",
        message: "ok",
        total: 1,
        data: [
          {
            id: 3,
            platform: "AtCoder",
            userId: 101,
            contestId: "abc300",
            contestName: "AtCoder Beginner Contest 300",
            contestUrl: "https://atcoder.jp/contests/abc300",
            rank: 0,
            totalCount: 0,
            acCount: 0,
            time: "1764999000",
          },
        ],
      }),
    )
    const response = await API.core.contest.list({ limit: 20, offset: 0, userId: 101 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/contest/list", {
      params: { limit: 20, offset: 0, userId: 101 },
    })
    expect(response.success).toBe(true)
    expect(response.data.data[0]?.timeRaw).toBe(1764999000)
    expect(response.data.data[0]?.time).not.toBe("1764999000")
  })

  it("contest.ranking：contest_id/limit/offset 参数透传", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: "0",
        message: "OK",
        contest: {
          id: 3,
          platform: "CodeForces",
          contestId: "1900",
          contestName: "CF Round 1900",
          avatar: "",
          contestUrl: "",
          totalCount: 0,
          time: "1764999000",
          endTime: "1765002600",
        },
        data: [],
        total: 47,
        problems: [],
        degradedReason: "",
      }),
    )
    const response = await API.core.contest.ranking({ contestId: "3", limit: 20, offset: 20 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/contest/ranking", {
      params: { contest_id: "3", limit: 20, offset: 20, groupId: undefined },
    })
    expect(response.success).toBe(true)
    expect(response.data.total).toBe(47)
  })
})
