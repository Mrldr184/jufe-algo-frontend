/** 首页年度热力图底层网格：年边界、补位、色阶、不可用占位与月份列对齐。 */
import { describe, expect, it } from "vitest"
import { buildHomeHeatmapCells, homeHeatmapMonthLabels, homeHeatmapWeekCount } from "../grid"

describe("buildHomeHeatmapCells", () => {
  it("2026 年周一起始：3 个补位 + 365 天，共 53 周 × 7 格", () => {
    const cells = buildHomeHeatmapCells(2026, [])
    expect(homeHeatmapWeekCount(2026)).toBe(53)
    expect(cells).toHaveLength(371)
    expect(cells.slice(0, 3)).toEqual([null, null, null])
    expect(cells[3]?.date).toBe("2026-01-01")
    expect(cells[367]?.date).toBe("2026-12-31")
    expect(cells.slice(368)).toEqual([null, null, null])
  })

  it("闰年从周日开始（2012）需要 54 周，首列 6 个补位", () => {
    const cells = buildHomeHeatmapCells(2012, [])
    expect(homeHeatmapWeekCount(2012)).toBe(54)
    expect(cells).toHaveLength(378)
    expect(cells.slice(0, 6)).toEqual([null, null, null, null, null, null])
    expect(cells[6]?.date).toBe("2012-01-01")
  })

  it("按 1→l1、2→l2、3~6→l3、7+→l4 分档，0 与未知日期是空格", () => {
    const cells = buildHomeHeatmapCells(2026, [
      { date: "2026-01-01", count: 1 },
      { date: "2026-01-02", count: 2 },
      { date: "2026-01-03", count: 6 },
      { date: "2026-01-04", count: 7 },
      { date: "2026-01-05", count: 0 },
      { date: "2026-01-06", count: -3 },
    ])
    const byDate = new Map(cells.filter(Boolean).map((cell) => [cell!.date, cell!]))
    expect(
      ["2026-01-01", "2026-01-02", "2026-01-03", "2026-01-04"].map((d) => byDate.get(d)?.level),
    ).toEqual([1, 2, 3, 4])
    expect(byDate.get("2026-01-05")?.count).toBe(0)
    expect(byDate.get("2026-01-06")?.level).toBe(0)
    expect(byDate.get("2026-02-01")?.level).toBe(0)
  })

  it("count 为 null 是「每日明细不可用」，不当 0 也不显示负数", () => {
    const cells = buildHomeHeatmapCells(2026, [
      { date: "2026-01-05", count: null },
      { date: "2026-01-06", count: 4 },
    ])
    const byDate = new Map(cells.filter(Boolean).map((cell) => [cell!.date, cell!]))
    expect(byDate.get("2026-01-05")).toMatchObject({ count: 0, level: 0, unavailable: true })
    expect(byDate.get("2026-01-06")).toMatchObject({ count: 4, level: 3, unavailable: false })
  })
})

describe("homeHeatmapMonthLabels", () => {
  it("12 个月标签按每月 1 日所在周列对齐，列号递增且不溢出网格", () => {
    for (let year = 2020; year <= 2035; year += 1) {
      const cells = buildHomeHeatmapCells(year, [])
      const labels = homeHeatmapMonthLabels(cells)
      expect(labels).toHaveLength(12)
      expect(labels.map((label) => label.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
      const weeks = homeHeatmapWeekCount(year)
      for (let index = 0; index < labels.length; index += 1) {
        const first = cells.findIndex(
          (cell) => cell?.date === year + "-" + String(index + 1).padStart(2, "0") + "-01",
        )
        expect(labels[index].column).toBe(Math.floor(first / 7) + 1)
        expect(labels[index].column).toBeGreaterThanOrEqual(1)
        expect(labels[index].column).toBeLessThanOrEqual(weeks)
        if (index > 0)
          expect(labels[index].column - labels[index - 1].column).toBeGreaterThanOrEqual(4)
      }
      // 12 月标签要能占满自己的 3 个列宽而不超出网格右缘
      expect(labels[11].column).toBeLessThanOrEqual(weeks - 2)
    }
  })

  it("空数组返回空标签", () => {
    expect(homeHeatmapMonthLabels([])).toEqual([])
  })
})
