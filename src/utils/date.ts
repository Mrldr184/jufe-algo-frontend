/**
 * 统一时间口径工具（BIZ-04 / BIZ-08）。
 *
 * 全站统计口径统一为 Asia/Shanghai（UTC+8，1991 年后无夏令时，可固定偏移）：
 * - 日期 key 用 `formatShanghaiDateKey`，禁止再用 `toISOString().slice(0, 10)`（那是 UTC 日期）；
 * - 周口径与后端一致：周一 00:00（Asia/Shanghai）为一周起点，禁止滚动 7 天与日历周混用。
 */

/** Asia/Shanghai 相对 UTC 的固定偏移（UTC+8，无夏令时） */
export const SHANGHAI_OFFSET_MS = 8 * 60 * 60 * 1000

/** 一天的毫秒数 */
export const DAY_MS = 24 * 60 * 60 * 1000

export interface ShanghaiDateParts {
  year: number
  /** 1-12 */
  month: number
  /** 1-31 */
  day: number
  hour: number
  minute: number
  /** 0=周日 … 6=周六 */
  weekday: number
}

/** 把绝对时间换算成 Asia/Shanghai 的日历字段（不依赖运行环境时区） */
export const shanghaiDateParts = (date: Date = new Date()): ShanghaiDateParts => {
  const shifted = new Date(date.getTime() + SHANGHAI_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    weekday: shifted.getUTCDay(),
  }
}

const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))

/** 秒级时间戳 → Asia/Shanghai 日期 key（YYYY-MM-DD） */
export const formatShanghaiDateKey = (timeSeconds: number): string => {
  const parts = shanghaiDateParts(new Date(Number(timeSeconds || 0) * 1000))
  return `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)}`
}

/** 秒级时间戳 → Asia/Shanghai 月份 key（YYYY-MM） */
export const formatShanghaiMonthKey = (timeSeconds: number): string =>
  formatShanghaiDateKey(timeSeconds).slice(0, 7)

/** 日期对象 → Asia/Shanghai 日期 key（YYYY-MM-DD） */
export const formatShanghaiDate = (date: Date = new Date()): string => {
  const parts = shanghaiDateParts(date)
  return `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)}`
}

/** 后端热力图接口允许的最大日期跨度（含首尾），与 backend maxHeatmapDays 保持一致 */
export const MAX_HEATMAP_DAYS = 400

export interface ShanghaiDateRange {
  startDate: string
  endDate: string
}

/**
 * 构造热力图接口请求区间（修复 Heatmap 400 回归）：
 * - startDate/endDate 统一为 YYYY-MM-DD（Asia/Shanghai）；
 * - 跨度收敛到 ≤ maxDays 天（含首尾），默认 400，绝不超出后端校验。
 */
export const buildShanghaiDateRange = (
  now: Date = new Date(),
  maxDays: number = MAX_HEATMAP_DAYS,
): ShanghaiDateRange => {
  const parsed = Number(maxDays)
  const days = Number.isFinite(parsed)
    ? Math.min(MAX_HEATMAP_DAYS, Math.max(1, Math.floor(parsed)))
    : MAX_HEATMAP_DAYS
  return {
    startDate: formatShanghaiDate(new Date(now.getTime() - (days - 1) * DAY_MS)),
    endDate: formatShanghaiDate(now),
  }
}

/** 秒级时间戳 → Asia/Shanghai 小时（0-23），用于夜间/时段口径 */
export const getShanghaiHour = (timeSeconds: number): number =>
  shanghaiDateParts(new Date(Number(timeSeconds || 0) * 1000)).hour

/** 秒级时间戳 → Asia/Shanghai 分钟（0-59） */
export const getShanghaiMinute = (timeSeconds: number): number =>
  shanghaiDateParts(new Date(Number(timeSeconds || 0) * 1000)).minute

/**
 * 当前所在自然周的起点（周一 00:00 Asia/Shanghai），返回 Date（绝对时间）。
 * 与后端 `getWeekStart`（周一为一周起点、Asia/Shanghai）保持一致。
 */
export const shanghaiWeekStartDate = (now: Date = new Date()): Date => {
  const parts = shanghaiDateParts(now)
  const dayStartMs = Date.UTC(parts.year, parts.month - 1, parts.day) - SHANGHAI_OFFSET_MS
  const daysSinceMonday = (parts.weekday + 6) % 7
  return new Date(dayStartMs - daysSinceMonday * DAY_MS)
}

/** 当前自然周起点（秒级时间戳，Asia/Shanghai 周一 00:00） */
export const shanghaiWeekStartSeconds = (now: Date = new Date()): number =>
  Math.floor(shanghaiWeekStartDate(now).getTime() / 1000)
