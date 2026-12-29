/** 空态判定：AC 与提交都 0 才空；只有 WA 提交（AC 全 0）的账号必须进数据态。 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { DashboardMetrics, MetricComparison } from "../api"

const { fetchDashboardMetrics } = vi.hoisted(() => ({ fetchDashboardMetrics: vi.fn() }))
vi.mock("../api", () => ({ fetchDashboardMetrics }))

import { useDashboard } from "../useDashboard"

const comparison = (current: number | null, previous: number | null = 0): MetricComparison => ({
  current,
  previous,
  delta: null,
  deltaPercent: null,
  direction: "FLAT",
})

const metrics = (overrides: Partial<DashboardMetrics> = {}): DashboardMetrics => ({
  careerAcSubmits: 0,
  careerSolvedProblems: 0,
  todayAcSubmits: 0,
  year: comparison(0),
  month: comparison(0),
  week: comparison(0),
  submits: {
    career: 0,
    today: 0,
    year: comparison(0),
    month: comparison(0),
    week: comparison(0),
  },
  excludedPlatforms: [],
  ...overrides,
})

const loaded = async (data: DashboardMetrics) => {
  fetchDashboardMetrics.mockResolvedValueOnce({ data, problem: null })
  const state = useDashboard(() => "user-1")
  await state.load()
  return state
}

describe("useDashboard 空态判定", () => {
  beforeEach(() => {
    fetchDashboardMetrics.mockReset()
  })

  it("AC 与提交全为 0 → 空态", async () => {
    const state = await loaded(metrics())
    expect(state.isEmpty.value).toBe(true)
  })

  it("只有 WA 提交（AC 全 0、提交 > 0）→ 不是空态", async () => {
    const state = await loaded(
      metrics({
        submits: {
          career: 12,
          today: 2,
          year: comparison(8),
          month: comparison(3),
          week: comparison(1),
        },
      }),
    )
    expect(state.isEmpty.value).toBe(false)
  })

  it("任一口径的提交非 0 就不是空态（生涯 / 今日 / 年 / 月 / 周）", async () => {
    const cases: DashboardMetrics["submits"][] = [
      { career: 1, today: 0, year: comparison(0), month: comparison(0), week: comparison(0) },
      { career: 0, today: 1, year: comparison(0), month: comparison(0), week: comparison(0) },
      { career: 0, today: 0, year: comparison(1), month: comparison(0), week: comparison(0) },
      { career: 0, today: 0, year: comparison(0), month: comparison(1), week: comparison(0) },
      { career: 0, today: 0, year: comparison(0), month: comparison(0), week: comparison(1) },
    ]
    for (const submits of cases) {
      const state = await loaded(metrics({ submits }))
      expect(state.isEmpty.value).toBe(false)
    }
  })

  it("旧后端 submits=null 且 AC 全 0 → 沿用原 AC 空态口径", async () => {
    const state = await loaded(metrics({ submits: null }))
    expect(state.isEmpty.value).toBe(true)
  })

  it("AC 有 null 时沿用原规则不判空（缺失不是 0）", async () => {
    const state = await loaded(
      metrics({
        careerSolvedProblems: null,
      }),
    )
    expect(state.isEmpty.value).toBe(false)
  })

  it("AC 全 0 且提交字段为 null / 缺失时，不参与空态判定", async () => {
    const state = await loaded(
      metrics({
        submits: {
          career: null,
          today: null,
          year: null,
          month: null,
          week: null,
        },
      }),
    )
    expect(state.isEmpty.value).toBe(true)
    const partial = await loaded(
      metrics({
        submits: {
          career: null,
          today: 0,
          year: null,
          month: comparison(0),
          week: null,
        },
      }),
    )
    expect(partial.isEmpty.value).toBe(true)
    const withValue = await loaded(
      metrics({
        submits: {
          career: null,
          today: null,
          year: comparison(4),
          month: null,
          week: null,
        },
      }),
    )
    expect(withValue.isEmpty.value).toBe(false)
  })
})
