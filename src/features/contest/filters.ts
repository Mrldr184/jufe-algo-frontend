/**
 * 比赛筛选口径：平台 chips、时间范围预设与自定义日期到 RFC3339 的转换。
 *
 * 后端按 start_at 闭区间过滤；自定义日期按上海自然日换算，避免浏览器时区把日期漂移一天。
 */
import type { ContestsQuery } from "./api"
import { PLATFORM_ORDER_UPPER } from "@/shared/utils/platform"

export type ContestPlatformValue = NonNullable<ContestsQuery["platform"]>

/** 平台 chips 展示顺序（统一走平台目录；标签走 shared/utils/platform.ts）。 */
export const CONTEST_PLATFORM_FILTERS: readonly ContestPlatformValue[] = PLATFORM_ORDER_UPPER

export type ContestTimePreset = "all" | "7d" | "30d" | "90d" | "1y" | "custom"

export const CONTEST_TIME_PRESETS: ReadonlyArray<{
  value: ContestTimePreset
  label: string
  days?: number
}> = [
  { value: "all", label: "不限时间" },
  { value: "7d", label: "近7天", days: 7 },
  { value: "30d", label: "近30天", days: 30 },
  { value: "90d", label: "近90天", days: 90 },
  { value: "1y", label: "近一年", days: 365 },
  { value: "custom", label: "自定义" },
]

export interface ContestTimeRange {
  from?: string
  to?: string
}

export type ContestQueryPatch = Partial<
  Pick<ContestsQuery, "q" | "platform" | "from" | "to" | "joined">
>

const DAY_MS = 86400000

/** 预设区间：近 N 天以点击时刻为终点；不限时间为空区间（不带 from/to）。 */
export const contestTimePresetRange = (
  preset: ContestTimePreset,
  now: Date = new Date(),
): ContestTimeRange => {
  const option = CONTEST_TIME_PRESETS.find((item) => item.value === preset)
  if (!option?.days) return {}
  return {
    from: new Date(now.getTime() - option.days * DAY_MS).toISOString(),
    to: now.toISOString(),
  }
}

const DATE_TEXT = /^(\d{4})-(\d{2})-(\d{2})$/

export const isValidContestDate = (value: string): boolean => {
  const match = DATE_TEXT.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

/** 自定义起止日期的校验错误；返回空串表示可应用。 */
export const contestCustomRangeError = (from: string, to: string): string => {
  if (!from && !to) return ""
  if (!from || !to) return "请选择开始和结束日期"
  if (!isValidContestDate(from) || !isValidContestDate(to)) return "日期格式不正确"
  if (from > to) return "开始日期不能晚于结束日期"
  return ""
}

/** 上海自然日闭区间 → RFC3339（UTC）；日期不完整或不合法时返回 null。 */
export const shanghaiContestDateRange = (from: string, to: string): ContestTimeRange | null => {
  if (contestCustomRangeError(from, to) !== "") return null
  if (!from || !to) return null
  const start = Date.parse(from + "T00:00:00+08:00")
  const end = Date.parse(to + "T23:59:59+08:00")
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null
  return { from: new Date(start).toISOString(), to: new Date(end).toISOString() }
}
