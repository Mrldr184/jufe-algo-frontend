/** overview → 首页领域模型：submits 映射保留 null；旧后端缺 submits 时 AC-only。 */
import { describe, expect, it } from "vitest"
import { http } from "msw"
import { json } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { fetchDashboardMetrics } from "../api"

const USER_ID = "01930000-0000-7000-8000-000000000101"

const acComparison = (
  ac: number | null,
  previous: number | null,
  delta: number | null,
  deltaPercent: number | null,
  direction: string | null,
) => ({
  ac_submits: ac,
  previous_ac_submits: previous,
  delta,
  delta_percent: deltaPercent,
  direction,
})

const overview = (overrides: Record<string, unknown> = {}) => ({
  user_id: USER_ID,
  career_ac_submits: 373,
  career_solved_problems: 301,
  today_ac_submits: 4,
  year: acComparison(273, 60, 213, 355, "UP"),
  month: acComparison(16, 22, -6, -27.3, "DOWN"),
  week: acComparison(0, 4, -4, -100, "DOWN"),
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
  ...overrides,
})

const serve = (body: unknown) =>
  server.use(http.get("/api/users/:id/statistics/overview", () => json(body as object)))

describe("fetchDashboardMetrics", () => {
  it("映射完整 overview：AC 对比与 submits 对比各取自己的字段", async () => {
    serve(
      overview({
        submits: {
          career: 622,
          today: 0,
          year: {
            submits: 528,
            previous_submits: 94,
            delta: 434,
            delta_percent: 461.7,
            direction: "UP",
          },
          month: {
            submits: 13,
            previous_submits: 81,
            delta: -68,
            delta_percent: -84,
            direction: "DOWN",
          },
          week: {
            submits: 0,
            previous_submits: 7,
            delta: -7,
            delta_percent: -100,
            direction: "DOWN",
          },
        },
      }),
    )
    const result = await fetchDashboardMetrics(USER_ID)
    expect(result.problem).toBeNull()
    const data = result.data!
    expect(data.careerAcSubmits).toBe(373)
    expect(data.careerSolvedProblems).toBe(301)
    expect(data.todayAcSubmits).toBe(4)
    expect(data.year).toEqual({
      current: 273,
      previous: 60,
      delta: 213,
      deltaPercent: 355,
      direction: "UP",
    })
    expect(data.month).toEqual({
      current: 16,
      previous: 22,
      delta: -6,
      deltaPercent: -27.3,
      direction: "DOWN",
    })
    expect(data.week).toMatchObject({
      current: 0,
      previous: 4,
      deltaPercent: -100,
      direction: "DOWN",
    })
    // 提交数来自 submits，不取 solved（301）也不取 AC
    expect(data.submits).toEqual({
      career: 622,
      today: 0,
      year: { current: 528, previous: 94, delta: 434, deltaPercent: 461.7, direction: "UP" },
      month: { current: 13, previous: 81, delta: -68, deltaPercent: -84, direction: "DOWN" },
      week: { current: 0, previous: 7, delta: -7, deltaPercent: -100, direction: "DOWN" },
    })
    expect(data.excludedPlatforms).toEqual(["LEETCODE"])
  })

  it("旧后端缺 submits：submits 为 null，AC 数据不受影响", async () => {
    serve(overview())
    const result = await fetchDashboardMetrics(USER_ID)
    expect(result.problem).toBeNull()
    const data = result.data!
    expect(data.submits).toBeNull()
    expect(data.careerAcSubmits).toBe(373)
    expect(data.careerSolvedProblems).toBe(301)
    expect(data.year).toMatchObject({ current: 273, previous: 60, deltaPercent: 355 })
  })

  it("submits 字段缺失 / 类型不对 / 非有限数保留 null，不兜底成 0；缺上期则不算百分比", async () => {
    serve(
      overview({
        submits: {
          career: null,
          today: "12",
          year: { submits: 10, delta: 4, delta_percent: 66.7, direction: "UP" },
          month: {
            submits: null,
            previous_submits: 0,
            delta: null,
            delta_percent: null,
            direction: "FLAT",
          },
          week: null,
        },
      }),
    )
    const result = await fetchDashboardMetrics(USER_ID)
    expect(result.data!.submits).toEqual({
      career: null,
      today: null,
      year: { current: 10, previous: null, delta: 4, deltaPercent: null, direction: "UP" },
      month: { current: null, previous: 0, delta: null, deltaPercent: null, direction: "FLAT" },
      week: null,
    })
    expect(Object.values(result.data!.submits!)).toContain(null)
  })

  it("submits 不是对象时整组为 null；availability 未知平台过滤掉", async () => {
    serve(
      overview({
        submits: "bad",
        availability: {
          submit_history_available: true,
          ac_detail_available: false,
          excluded_platforms: ["LEETCODE", "UNKNOWN", "LEETCODE"],
        },
      }),
    )
    const result = await fetchDashboardMetrics(USER_ID)
    expect(result.data!.submits).toBeNull()
    expect(result.data!.excludedPlatforms).toEqual(["LEETCODE"])
  })
})
