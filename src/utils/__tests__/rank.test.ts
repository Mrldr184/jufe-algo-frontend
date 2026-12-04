import { describe, expect, it } from "vitest"
import {
  buildRankActiveChart,
  buildRankHeatmap,
  classTypeBadgeClass,
  classTypeLabel,
  formatRankDateTime,
  parseRankQuery,
  RANK_PAGE_SIZE,
  RANK_RANGE_OPTIONS,
  rankActiveChartSummary,
  rankQueryFor,
  rankTotalPages,
  sliceRankPage,
} from "../rank"

describe("排行榜 URL / 范围（spec §10.1 / §10.4）", () => {
  it("五个范围项齐全", () => {
    expect(RANK_RANGE_OPTIONS.map((item) => item.value)).toEqual([
      "user",
      "class",
      "team",
      "class-detail",
      "team-detail",
    ])
  })

  it("parseRankQuery 解析 scope/id/window/page，非法值回落", () => {
    expect(parseRankQuery({ scope: "class", id: "12", window: "week", page: "2" })).toEqual({
      range: "class-detail",
      scope: "class",
      targetId: 12,
      window: "week",
      page: 2,
    })
    expect(parseRankQuery({ scope: "team", id: "7" })).toEqual({
      range: "team-detail",
      scope: "team",
      targetId: 7,
      window: "career",
      page: 1,
    })
    expect(parseRankQuery({ scope: "class" })).toMatchObject({ range: "class", targetId: 0 })
    expect(parseRankQuery({})).toEqual({
      range: "user",
      scope: "user",
      targetId: 0,
      window: "career",
      page: 1,
    })
    expect(parseRankQuery({ scope: "class", id: "abc", window: "x", page: "-2" })).toMatchObject({
      range: "class",
      targetId: 0,
      window: "career",
      page: 1,
    })
  })

  it("rankQueryFor 生成干净可分享的 query（默认值省略）", () => {
    expect(rankQueryFor({ range: "user" })).toEqual({ scope: "user" })
    expect(rankQueryFor({ range: "class" })).toEqual({ scope: "class" })
    expect(rankQueryFor({ range: "class-detail", targetId: 3, window: "week", page: 2 })).toEqual({
      scope: "class",
      id: "3",
      window: "week",
      page: "2",
    })
    expect(rankQueryFor({ range: "team-detail", targetId: 9 })).toEqual({
      scope: "team",
      id: "9",
    })
    // 全站视图不把 id 写进分享链接
    expect(rankQueryFor({ range: "user", targetId: 9 })).toEqual({ scope: "user" })
  })

  it("班级类型文案与 badge 色类", () => {
    expect(classTypeLabel("admin")).toBe("行政班")
    expect(classTypeLabel("elective")).toBe("选班班")
    expect(classTypeLabel("")).toBe("班级")
    expect(classTypeBadgeClass("admin")).toBe("other")
    expect(classTypeBadgeClass("elective")).toBe("ac")
  })

  it("formatRankDateTime 按北京时间展示，0 / 非法值为 —", () => {
    // 2026-01-02 00:30 UTC = 北京时间 08:30
    expect(formatRankDateTime(Date.UTC(2026, 0, 2, 0, 30) / 1000)).toBe("01-02 08:30")
    expect(formatRankDateTime(0)).toBe("—")
    expect(formatRankDateTime("bad")).toBe("—")
  })
})

describe("分页（客户端分页，pageSize=20）", () => {
  it("总页数至少 1 页", () => {
    expect(RANK_PAGE_SIZE).toBe(20)
    expect(rankTotalPages(0)).toBe(1)
    expect(rankTotalPages(20)).toBe(1)
    expect(rankTotalPages(21)).toBe(2)
    expect(rankTotalPages("41")).toBe(3)
  })

  it("sliceRankPage 越界自动收敛", () => {
    const rows = Array.from({ length: 45 }, (_, index) => index)
    expect(sliceRankPage(rows, 1)).toHaveLength(20)
    expect(sliceRankPage(rows, 3)).toHaveLength(5)
    expect(sliceRankPage(rows, 99)[0]).toBe(40)
    expect(sliceRankPage(rows, 0)[0]).toBe(0)
    expect(sliceRankPage([], 2)).toEqual([])
  })
})

describe("班级详情数据整形（热力图 + 活跃曲线）", () => {
  it("buildRankHeatmap 按年度铺格子并汇总活跃天数/最长连续/合计 AC", () => {
    const dailyAc = [
      { date: "2026-01-02", count: 3 },
      { date: "2026-01-03", count: 1 },
      { date: "2026-01-04", count: 2 },
    ]
    const view = buildRankHeatmap(dailyAc, 2026)
    expect(view.year).toBe(2026)
    expect(view.cells.length % 7).toBe(0)
    expect(view.activeDays).toBe(3)
    expect(view.longestStreak).toBe(3)
    expect(view.totalAc).toBe(6)
    expect(view.cells.some((cell) => cell && cell.date === "2026-01-02" && cell.count === 3)).toBe(
      true,
    )
  })

  it("buildRankHeatmap 空数据不崩溃", () => {
    const view = buildRankHeatmap(undefined, 2026)
    expect(view.activeDays).toBe(0)
    expect(view.longestStreak).toBe(0)
    expect(view.totalAc).toBe(0)
  })

  it("buildRankActiveChart 生成折线/面积 path 与月份刻度", () => {
    const data = [
      { date: "2026-01-01", count: 0 },
      { date: "2026-01-02", count: 4 },
      { date: "2026-02-01", count: 2 },
    ]
    const chart = buildRankActiveChart(data, 360, 120)
    expect(chart.width).toBe(360)
    expect(chart.height).toBe(120)
    expect(chart.maxValue).toBe(4)
    expect(chart.points).toHaveLength(3)
    expect(chart.linePath.startsWith("M ")).toBe(true)
    expect(chart.linePath).toContain(" L ")
    expect(chart.areaPath.endsWith(" Z")).toBe(true)
    expect(chart.monthLabels.map((label) => label.text)).toEqual(["1月", "2月"])
    // y 轴：count 越大 y 越小（向上）
    expect(chart.points[1].y).toBeLessThan(chart.points[0].y)
    // x 轴首尾贴边、单调递增
    expect(chart.points[0].x).toBe(8)
    expect(chart.points[2].x).toBe(352)
  })

  it("buildRankActiveChart 空数据与单点数据安全", () => {
    const empty = buildRankActiveChart([])
    expect(empty.linePath).toBe("")
    expect(empty.areaPath).toBe("")
    expect(empty.points).toEqual([])

    const single = buildRankActiveChart([{ date: "2026-03-01", count: 5 }])
    expect(single.points).toHaveLength(1)
    expect(single.linePath.startsWith("M ")).toBe(true)
    expect(single.areaPath.endsWith(" Z")).toBe(true)
  })

  it("rankActiveChartSummary 汇总峰值/平均/活跃天数", () => {
    const summary = rankActiveChartSummary([
      { date: "2026-01-01", count: 0 },
      { date: "2026-01-02", count: 4 },
      { date: "2026-01-03", count: 2 },
    ])
    expect(summary).toEqual({ peak: 4, average: 2, activeDays: 2 })
    expect(rankActiveChartSummary(undefined)).toEqual({ peak: 0, average: 0, activeDays: 0 })
  })
})
