/**
 * 首页年度热力图纯函数：把整年接口数据铺成周一起始的 53/54 周 × 7 天网格，
 * 并把月份标签对齐到每月 1 日所在周列。
 *
 * 不复用 shared/utils/heatmapYear 的 buildYearHeatmapCells：那份是训练页基线，
 * 会把 -1 兜底成 0；首页要把「AC 每日明细不可用」单独保留，不能当作 0 画格。
 */
import {
  dateKeyOfYearDay,
  daysInYear,
  firstWeekdayMondayIndex,
  heatmapLevel4,
} from "@/shared/utils/heatmapYear"

export interface HomeHeatmapDatum {
  date: string
  /** null 表示当日只有汇总、没有每日明细（AC 模式的力扣） */
  count: number | null
}

export interface HomeHeatmapCell {
  date: string
  count: number
  /** 0 无数据，1..4 对应 .l1-.l4 */
  level: number
  unavailable: boolean
}

export interface HomeHeatmapMonthLabel {
  month: number
  column: number
}

export const homeHeatmapWeekCount = (year: number): number =>
  Math.ceil((firstWeekdayMondayIndex(year) + daysInYear(year)) / 7)

/** 铺成 weeks × 7 的日期顺序数组；首尾补 null。 */
export const buildHomeHeatmapCells = (
  year: number,
  data?: readonly HomeHeatmapDatum[] | null,
): Array<HomeHeatmapCell | null> => {
  const counts = new Map<string, number | null>()
  for (const item of data ?? []) {
    if (!item || typeof item.date !== "string" || !item.date) continue
    const raw = item.count
    if (raw === null || raw === undefined) {
      counts.set(item.date, null)
      continue
    }
    const value = Number(raw)
    counts.set(item.date, Number.isFinite(value) && value > 0 ? value : 0)
  }
  const leading = firstWeekdayMondayIndex(year)
  const days = daysInYear(year)
  const total = homeHeatmapWeekCount(year) * 7
  const cells: Array<HomeHeatmapCell | null> = []
  for (let index = 0; index < total; index += 1) {
    const dayIndex = index - leading
    if (dayIndex < 0 || dayIndex >= days) {
      cells.push(null)
      continue
    }
    const date = dateKeyOfYearDay(year, dayIndex)
    const raw = counts.get(date)
    const unavailable = raw === null
    const count = unavailable ? 0 : (raw ?? 0)
    cells.push({ date, count, level: heatmapLevel4(count), unavailable })
  }
  return cells
}

/** 12 个月标签各自的起始周列（1 起，对应 grid 列）。 */
export const homeHeatmapMonthLabels = (
  cells: ReadonlyArray<HomeHeatmapCell | null>,
): HomeHeatmapMonthLabel[] => {
  const columns = new Map<number, number>()
  cells.forEach((cell, index) => {
    if (!cell) return
    const month = Number(cell.date.slice(5, 7))
    if (!Number.isInteger(month) || month < 1 || month > 12) return
    if (!columns.has(month)) columns.set(month, Math.floor(index / 7) + 1)
  })
  return [...columns.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([month, column]) => ({ month, column }))
}
