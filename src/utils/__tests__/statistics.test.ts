import { describe, expect, it } from "vitest"
import type { CoreStatisticRankingItem } from "../api"
import {
  buildHeatmapRange,
  calculateDataZoomRange,
  formatDateParam,
  formatHeatmapAxisDate,
  formatRatePercent,
  mapTeamRankingRows,
  mapUserRankingRows,
  parseDayStartMs,
  sortDailyData,
} from "../statistics"

const userItem = (overrides: Partial<CoreStatisticRankingItem> = {}): CoreStatisticRankingItem => ({
  id: 7,
  userId: 7,
  username: "alice",
  name: "Alice",
  avatar: "a.png",
  groupId: 3,
  acCount: 12,
  submitCount: 30,
  lastSubmitTime: 1700000000,
  members: 1,
  period: {
    ac: {
      today: 1,
      thisWeek: 3,
      lastWeek: 1,
      thisMonth: 5,
      lastMonth: 2,
      thisYear: 10,
      lastYear: 1,
      total: 12,
    },
    submit: {
      today: 2,
      thisWeek: 6,
      lastWeek: 3,
      thisMonth: 9,
      lastMonth: 4,
      thisYear: 20,
      lastYear: 3,
      total: 30,
    },
  },
  ...overrides,
})

describe("mapUserRankingRows", () => {
  it("maps ranking fields and keeps global rank offset", () => {
    const rows = mapUserRankingRows(
      [userItem(), userItem({ id: 8, userId: 8, username: "bob" })],
      11,
    )
    expect(rows).toHaveLength(2)
    expect(rows[0].rank).toBe(11)
    expect(rows[1].rank).toBe(12)
    expect(rows[0]).toMatchObject({
      id: 7,
      avatar: "a.png",
      name: "Alice",
      subText: "@alice",
      acTotal: 12,
      submitTotal: 30,
      lastSubmit: "1700000000",
      members: 1,
      groupId: 3,
    })
    expect(rows[0].status).toBeTruthy()
  })

  it("falls back to username/id when display name is empty", () => {
    const rows = mapUserRankingRows([userItem({ name: "", username: "bob" })])
    expect(rows[0].name).toBe("bob")
    const fallback = mapUserRankingRows([userItem({ name: "", username: "", userId: 9 })])
    expect(fallback[0].name).toBe("用户 9")
  })

  it("handles missing lastSubmitTime as empty string (rendered as 暂无提交)", () => {
    expect(mapUserRankingRows([userItem({ lastSubmitTime: 0 })])[0].lastSubmit).toBe("")
  })
})

describe("mapTeamRankingRows", () => {
  it("maps aggregated team fields without extra per-team requests", () => {
    const rows = mapTeamRankingRows(
      [
        {
          id: 3,
          name: "Team A",
          groupName: "Team A",
          avatar: "t.png",
          describe: "desc",
          groupId: 3,
          acCount: 20,
          submitCount: 50,
          lastSubmitTime: 1700000001,
          members: 4,
        },
      ],
      21,
    )
    expect(rows[0]).toMatchObject({
      rank: 21,
      id: 3,
      name: "Team A",
      subText: "desc",
      acTotal: 20,
      submitTotal: 50,
      lastSubmit: "1700000001",
      members: 4,
      scoreMembers: 4,
    })
  })
})

describe("heatmap date helpers", () => {
  it("formats date params as YYYY-MM-DD with zero padding", () => {
    expect(formatDateParam(new Date(2026, 0, 5))).toBe("2026-01-05")
    expect(formatDateParam(new Date(2026, 11, 2))).toBe("2026-12-02")
  })

  it("builds heatmap range in YYYY-MM-DD and <=400 days（修复 400 回归）", () => {
    const range = buildHeatmapRange(new Date("2026-12-02T04:00:00Z"))
    expect(range).toEqual({ startDate: "2025-10-29", endDate: "2026-12-02" })
    const spanDays =
      (Date.parse(`${range.endDate}T00:00:00Z`) - Date.parse(`${range.startDate}T00:00:00Z`)) /
        86400000 +
      1
    expect(spanDays).toBe(400)
  })

  it("clamps heatmap range to backend max span", () => {
    expect(buildHeatmapRange(new Date("2026-12-02T04:00:00Z"), 5000)).toEqual({
      startDate: "2025-10-29",
      endDate: "2026-12-02",
    })
    expect(buildHeatmapRange(new Date("2026-12-02T04:00:00Z"), 1)).toEqual({
      startDate: "2026-12-02",
      endDate: "2026-12-02",
    })
  })

  it("formats rate with dash instead of NaN", () => {
    expect(formatRatePercent(1, 4)).toBe("25.00%")
    expect(formatRatePercent(0, 4)).toBe("0.00%")
    expect(formatRatePercent(5, 0)).toBe("—")
    expect(formatRatePercent(0, 0)).toBe("—")
    expect(formatRatePercent(Number.NaN, 3)).toBe("—")
    expect(formatRatePercent(3, Number.NaN)).toBe("—")
  })

  it("parses day start and rejects invalid values", () => {
    expect(parseDayStartMs("2026-12-02T00:00:00")).toBe(new Date(2026, 11, 2).getTime())
    expect(parseDayStartMs("20231202")).toBe(0)
    expect(parseDayStartMs("")).toBe(0)
    expect(parseDayStartMs("not-a-date")).toBe(0)
  })

  it("sorts daily data ascending without mutating input", () => {
    const input = [
      { date: "2026-12-02", count: 2 },
      { date: "2026-11-01", count: 1 },
    ]
    const sorted = sortDailyData(input)
    expect(sorted.map((d) => d.date)).toEqual(["2026-11-01", "2026-12-02"])
    expect(input[0].date).toBe("2026-12-02")
  })

  it("formats axis date labels safely", () => {
    expect(formatHeatmapAxisDate("2026-12-02")).toBe("12-2")
    expect(formatHeatmapAxisDate("2026-01-05")).toBe("1-5")
    expect(formatHeatmapAxisDate("bad-value")).toBe("bad-value")
    expect(formatHeatmapAxisDate("")).toBe("")
  })
})

describe("calculateDataZoomRange", () => {
  it("returns NaN-safe range for empty data", () => {
    const range = calculateDataZoomRange(0)
    expect(Number.isNaN(range.startPercent)).toBe(false)
    expect(Number.isNaN(range.endPercent)).toBe(false)
    expect(range).toEqual({ startIndex: 0, endIndex: 0, startPercent: 0, endPercent: 100 })
  })

  it("shows all data when rows are within default window", () => {
    const range = calculateDataZoomRange(30)
    expect(range.startIndex).toBe(0)
    expect(range.endIndex).toBe(29)
    expect(range.startPercent).toBe(0)
    expect(range.endPercent).toBeCloseTo((29 / 30) * 100, 5)
  })

  it("focuses on latest 30 days for long ranges", () => {
    const range = calculateDataZoomRange(100)
    expect(range.startIndex).toBe(70)
    expect(range.endIndex).toBe(99)
    expect(range.startPercent).toBeCloseTo(70, 5)
    expect(range.endPercent).toBeCloseTo(99, 5)
  })
})
