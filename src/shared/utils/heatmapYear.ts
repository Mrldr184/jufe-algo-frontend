/**
 * 年度提交热力图纯函数（PR2 首页 / PR6 训练页复用）。
 *
 * 与旧 Calendar.vue 的区别：v11 热力图是「周一起始 × 53/54 周」的 371+ 格网格，
 * 首列/末列用透明格补齐，因此这里按「日顺序」返回格子数组，DOM 顺序即日期顺序
 * （CSS .heat 用 grid-auto-flow: column + 7 行，正好一列一周）。
 *
 * 数据来源：GET /api/core/statistic/heatmap 的 [{date,count}]（日期键为 Asia/Shanghai）。
 */

import { buildCountMap, type HeatmapDatum } from "@/shared/ui/chart/heatmapUtils"

export type { HeatmapDatum }

/** 热力图单个格子（null 表示补位格，不对应真实日期） */
export interface HeatmapCell {
  /** YYYY-MM-DD（Asia/Shanghai） */
  date: string
  count: number
  /** 0=无提交，1..4 对应 design-system 的 .heat i.l1-l4 */
  level: number
}

/** 闰年判定（公历规则） */
export const isLeapYear = (year: number): boolean =>
  (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0

/** 某年天数 */
export const daysInYear = (year: number): number => (isLeapYear(year) ? 366 : 365)

/**
 * 某年 1 月 1 日是周几（周一起始的索引：0=周一 … 6=周日）。
 * 用 UTC 计算，避免运行环境时区影响。
 */
export const firstWeekdayMondayIndex = (year: number): number => {
  const weekday = new Date(Date.UTC(year, 0, 1)).getUTCDay() // 0=周日 … 6=周六
  return (weekday + 6) % 7
}

/** 某年「第 dayIndex 天」（0 起）→ YYYY-MM-DD；同样用 UTC 计算，不依赖本地时区 */
export const dateKeyOfYearDay = (year: number, dayIndex: number): string => {
  const date = new Date(Date.UTC(year, 0, 1 + dayIndex))
  const month = String(date.getUTCMonth() + 1).padStart(2, "0")
  const day = String(date.getUTCDate()).padStart(2, "0")
  return `${date.getUTCFullYear()}-${month}-${day}`
}

/**
 * 提交次数 → 4 档色阶（对应 design-system 的 .l1-l4）。
 * v11 只有 4 档样式，沿用旧阈值口径收敛：1→l1、2→l2、3~6→l3、7+→l4。
 */
export const heatmapLevel4 = (count: number): number => {
  const value = Number(count)
  if (!Number.isFinite(value) || value <= 0) return 0
  if (value <= 1) return 1
  if (value <= 2) return 2
  if (value <= 6) return 3
  return 4
}

/**
 * 把接口数据铺成某年的热力图格子数组。
 * 长度 = 周数 × 7，首尾用 null 补齐；中间格子按日期顺序排列。
 */
export const buildYearHeatmapCells = (
  year: number,
  data?: readonly HeatmapDatum[] | null,
): Array<HeatmapCell | null> => {
  const counts = buildCountMap(data)
  // 负数是展示层约定的「每日明细不可用」占位（AC 模式的力扣），不能被折算成 0
  const unavailable = new Set<string>()
  for (const item of data ?? []) {
    if (!item || typeof item.date !== "string" || !item.date) continue
    if (Number(item.count) < 0) unavailable.add(item.date)
  }
  const leading = firstWeekdayMondayIndex(year)
  const days = daysInYear(year)
  const weeks = Math.ceil((leading + days) / 7)
  const total = weeks * 7
  const cells: Array<HeatmapCell | null> = []
  for (let index = 0; index < total; index += 1) {
    const dayIndex = index - leading
    if (dayIndex < 0 || dayIndex >= days) {
      cells.push(null)
      continue
    }
    const date = dateKeyOfYearDay(year, dayIndex)
    const count = unavailable.has(date) ? -1 : (counts.get(date) ?? 0)
    cells.push({ date, count, level: heatmapLevel4(count) })
  }
  return cells
}

/** 活跃天数：当天提交数 > 0 的天数 */
export interface HeatmapMonthLabel {
  /** 1-12 */
  month: number
  /** 该月 1 日所在周列（1 起，对应 grid 列） */
  column: number
}

/** 12 个月标签各自的起始周列（按真实日期对齐，不再均分 12 份）。 */
export const heatmapMonthLabels = (
  cells: ReadonlyArray<HeatmapCell | null>,
): HeatmapMonthLabel[] => {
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

export const heatmapActiveDays = (cells: ReadonlyArray<HeatmapCell | null>): number =>
  cells.reduce((sum, cell) => (cell && cell.count > 0 ? sum + 1 : sum), 0)

/** 最长连续：连续「有提交」的天数最大值（补位格会打断连续） */
export const heatmapLongestStreak = (cells: ReadonlyArray<HeatmapCell | null>): number => {
  let best = 0
  let current = 0
  for (const cell of cells) {
    if (cell && cell.count > 0) {
      current += 1
      if (current > best) best = current
    } else {
      current = 0
    }
  }
  return best
}
