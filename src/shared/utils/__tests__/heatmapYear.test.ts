import { describe, expect, it } from "vitest"
import {
  buildYearHeatmapCells,
  dateKeyOfYearDay,
  daysInYear,
  firstWeekdayMondayIndex,
  heatmapActiveDays,
  heatmapLevel4,
  heatmapLongestStreak,
  heatmapMonthLabels,
  isLeapYear,
} from "../heatmapYear"

describe("isLeapYear / daysInYear", () => {
  it("按公历规则判定闰年", () => {
    expect(isLeapYear(2024)).toBe(true)
    expect(isLeapYear(2026)).toBe(false)
    expect(isLeapYear(2000)).toBe(true)
    expect(isLeapYear(2100)).toBe(false)
  })

  it("返回全年天数", () => {
    expect(daysInYear(2026)).toBe(365)
    expect(daysInYear(2024)).toBe(366)
  })
})

describe("firstWeekdayMondayIndex / dateKeyOfYearDay", () => {
  it("周一起始的 1 月 1 日索引", () => {
    expect(firstWeekdayMondayIndex(2026)).toBe(3) // 2026-01-01 周四
    expect(firstWeekdayMondayIndex(2024)).toBe(0) // 2024-01-01 周一
    expect(firstWeekdayMondayIndex(2023)).toBe(6) // 2023-01-01 周日
  })

  it("按年内第几天生成上海日期键（含闰日）", () => {
    expect(dateKeyOfYearDay(2026, 0)).toBe("2026-01-01")
    expect(dateKeyOfYearDay(2026, 364)).toBe("2026-12-31")
    expect(dateKeyOfYearDay(2024, 59)).toBe("2024-02-29")
    expect(dateKeyOfYearDay(2024, 365)).toBe("2024-12-31")
  })
})

describe("heatmapLevel4", () => {
  it("4 档色阶边界：1/2/3~6/7+", () => {
    expect(heatmapLevel4(0)).toBe(0)
    expect(heatmapLevel4(-1)).toBe(0)
    expect(heatmapLevel4(Number.NaN)).toBe(0)
    expect(heatmapLevel4(1)).toBe(1)
    expect(heatmapLevel4(2)).toBe(2)
    expect(heatmapLevel4(3)).toBe(3)
    expect(heatmapLevel4(6)).toBe(3)
    expect(heatmapLevel4(7)).toBe(4)
    expect(heatmapLevel4(999)).toBe(4)
  })
})

describe("buildYearHeatmapCells", () => {
  it("2026 年铺成 53 周 × 7 = 371 格，首 3 格补位", () => {
    const cells = buildYearHeatmapCells(2026, [])
    expect(cells).toHaveLength(371)
    expect(cells[0]).toBeNull()
    expect(cells[1]).toBeNull()
    expect(cells[2]).toBeNull()
    expect(cells[3]?.date).toBe("2026-01-01")
    expect(cells[3]?.count).toBe(0)
    expect(cells[367]?.date).toBe("2026-12-31")
    expect(cells[368]).toBeNull()
    expect(cells[370]).toBeNull()
  })

  it("闰年 2024 从周一开始，铺成 53 周", () => {
    const cells = buildYearHeatmapCells(2024, [])
    expect(cells).toHaveLength(371)
    expect(cells[0]?.date).toBe("2024-01-01")
    expect(cells[365]?.date).toBe("2024-12-31")
    expect(cells[366]).toBeNull()
  })

  it("闰年且 1 月 1 日周日时溢出到 54 周（378 格）", () => {
    const cells = buildYearHeatmapCells(2012, [])
    expect(cells).toHaveLength(378)
    expect(cells[0]).toBeNull()
    expect(cells[5]).toBeNull()
    expect(cells[6]?.date).toBe("2012-01-01")
  })

  it("按日期回填提交数与色阶", () => {
    const cells = buildYearHeatmapCells(2026, [
      { date: "2026-01-01", count: 3 },
      { date: "2026-03-02", count: 9 },
      { date: "2025-12-31", count: 5 }, // 非本年数据不参与
      { date: "2026-13-01", count: 1 }, // 非法日期键忽略
    ])
    expect(cells[3]?.count).toBe(3)
    expect(cells[3]?.level).toBe(3)
    const march = cells.find((cell) => cell?.date === "2026-03-02")
    expect(march?.count).toBe(9)
    expect(march?.level).toBe(4)
  })
})

describe("heatmapActiveDays / heatmapLongestStreak", () => {
  const cells = buildYearHeatmapCells(2026, [
    { date: "2026-01-04", count: 1 }, // 周日
    { date: "2026-01-05", count: 2 }, // 下周一，跨周连续
    { date: "2026-01-06", count: 0 },
    { date: "2026-01-07", count: 1 },
  ])

  it("活跃天数为有提交的天数", () => {
    expect(heatmapActiveDays(cells)).toBe(3)
  })

  it("最长连续按日序列计算，跨周不中断、空档会中断", () => {
    expect(heatmapLongestStreak(cells)).toBe(2)
  })

  it("空数据返回 0", () => {
    const empty = buildYearHeatmapCells(2026, [])
    expect(heatmapActiveDays(empty)).toBe(0)
    expect(heatmapLongestStreak(empty)).toBe(0)
  })
})

describe("heatmapMonthLabels", () => {
  it("12 个月标签按每月 1 日所在周列对齐，列号递增", () => {
    const cells = buildYearHeatmapCells(2026, [])
    const labels = heatmapMonthLabels(cells)
    expect(labels.map((label) => label.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    expect(labels[0].column).toBe(1)
    for (let index = 1; index < labels.length; index += 1) {
      expect(labels[index].column).toBeGreaterThan(labels[index - 1].column)
    }
    const janFirstIndex = cells.findIndex((cell) => cell?.date === "2026-01-01")
    expect(labels[0].column).toBe(Math.floor(janFirstIndex / 7) + 1)
    const decFirstIndex = cells.findIndex((cell) => cell?.date === "2026-12-01")
    expect(labels[11].column).toBe(Math.floor(decFirstIndex / 7) + 1)
  })

  it("空数组返回空标签", () => {
    expect(heatmapMonthLabels([])).toEqual([])
  })
})
