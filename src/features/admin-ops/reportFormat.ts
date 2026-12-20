/**
 * 周期报告的纯格式化与周期日期算术（Asia/Shanghai 固定 UTC+8，不依赖运行环境时区）。
 *
 * 数字唯一来源是后端：这里只把契约值转成用户可读文本，不计算指标、不重排。
 * 日历算术用 UTC 正午无关的日历日期（Date.UTC），避免本地时区/DST 偏移。
 */
import { formatShanghaiDate, shanghaiDateParts } from "@/shared/utils/date"
import { toShanghaiDate } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import type {
  PeriodReport,
  PeriodReportComparison,
  PeriodReportKind,
  PeriodReportScope,
  ReportComparisonBasis,
  ReportMetric,
} from "./reportApi"

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))
const WEEKDAY_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"] as const

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value)

const parseCalendarDate = (date: string): Date => {
  const [year, month, day] = date.split("-").map(Number)
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1))
}

const formatCalendarDate = (date: Date): string =>
  `${date.getUTCFullYear()}-${padTwo(date.getUTCMonth() + 1)}-${padTwo(date.getUTCDate())}`

/** 严格 YYYY-MM-DD 且为真实存在的公历日期（如 2026-02-30 不合法） */
export const isValidAnchor = (value: unknown): value is string => {
  if (typeof value !== "string") return false
  const match = DATE_PATTERN.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 1000 || month < 1 || month > 12 || day < 1 || day > 31) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  )
}

/** 上海口径的今天（YYYY-MM-DD） */
export const todayShanghaiDate = (now: Date = new Date()): string => formatShanghaiDate(now)

/** 纯日历日加减（跨月/跨年由 UTC 日历自动处理） */
export const addCalendarDays = (date: string, days: number): string => {
  if (!isValidAnchor(date) || !Number.isFinite(days)) return ""
  const target = parseCalendarDate(date)
  target.setUTCDate(target.getUTCDate() + Math.trunc(days))
  return formatCalendarDate(target)
}

/** 把任意周期内日期归一到该周期起始日：WEEK→周一，MONTH→1 日 */
export const normalizePeriodAnchor = (period: PeriodReportKind, anchor: string): string => {
  if (!isValidAnchor(anchor)) return ""
  if (period === "MONTH") return `${anchor.slice(0, 7)}-01`
  const weekday = parseCalendarDate(anchor).getUTCDay()
  return addCalendarDays(anchor, -((weekday + 6) % 7))
}

/** 向前/向后整周期：WEEK 加减 7 天，MONTH 加减整月；返回目标周期起始日 */
export const stepAnchor = (period: PeriodReportKind, anchor: string, step: number): string => {
  const start = normalizePeriodAnchor(period, anchor)
  if (!start || !Number.isFinite(step)) return ""
  const delta = Math.trunc(step)
  if (period === "WEEK") return addCalendarDays(start, delta * 7)
  const date = parseCalendarDate(start)
  return formatCalendarDate(
    new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + delta, 1)),
  )
}

export const isCurrentPeriod = (
  period: PeriodReportKind,
  anchor: string,
  today: string = todayShanghaiDate(),
): boolean => {
  const normalized = normalizePeriodAnchor(period, anchor)
  return normalized !== "" && normalized === normalizePeriodAnchor(period, today)
}

/** 下一期起日不晚于今天才可继续前进；当前周期不能进入未来 */
export const canGoNextPeriod = (
  period: PeriodReportKind,
  anchor: string,
  today: string = todayShanghaiDate(),
): boolean => {
  if (!isValidAnchor(today)) return false
  const next = stepAnchor(period, anchor, 1)
  return next !== "" && next <= today
}

const weekdayLabel = (date: string): string =>
  WEEKDAY_LABELS[parseCalendarDate(date).getUTCDay()] ?? ""

/** 控制卡的周期区间文案：周报「周一 — 周日」，月报「1 日 — 月末」 */
export const formatPeriodRange = (period: PeriodReportKind, anchor: string): string => {
  const start = normalizePeriodAnchor(period, anchor)
  if (!start) return "—"
  if (period === "MONTH") {
    const date = parseCalendarDate(start)
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))
    return `${start} — ${formatCalendarDate(end)}`
  }
  const end = addCalendarDays(start, 6)
  return `${start} ${weekdayLabel(start)} — ${end} ${weekdayLabel(end)}`
}

export const formatReportKindLabel = (period: PeriodReportKind): string =>
  period === "MONTH" ? "月报" : "周报"

/** RFC3339 → YYYY-MM-DD HH:mm（Asia/Shanghai） */
export const formatShanghaiDateTime = (input: unknown): string => {
  const date = toShanghaiDate(input)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  return (
    `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)} ` +
    `${padTwo(parts.hour)}:${padTwo(parts.minute)}`
  )
}

export const comparisonBasisLabel = (basis: ReportComparisonBasis | string): string => {
  if (basis === "PREVIOUS_PERIOD") return "上一完整周期"
  if (basis === "PREVIOUS_SAME_SPAN") return "上期同期"
  return basis
}

const shanghaiDayOf = (input: unknown): string => {
  const date = toShanghaiDate(input)
  return date ? formatShanghaiDate(date) : "—"
}

/** 右开边界前 1ms 所在的上海日历日；次日 00:00 的边界不能显示成区间结束日 */
const shanghaiDayBefore = (input: unknown): string => {
  const date = toShanghaiDate(input)
  return date ? formatShanghaiDate(new Date(date.getTime() - 1)) : "—"
}

/** 对比行：只给基准名与纯日期区间，不带 00:00/24:00 与时区字样。 */
export const formatComparisonLine = (comparison: PeriodReportComparison): string => {
  const endBoundary =
    comparison.basis === "PREVIOUS_SAME_SPAN" ? comparison.window_end : comparison.ends_at
  const range = `${shanghaiDayOf(comparison.starts_at)} — ${shanghaiDayBefore(endBoundary)}`
  return `对比${comparisonBasisLabel(comparison.basis)}：${range}`
}

/** 汇总卡窗口行：状态并入；仅进行中追加数据截至。 */
export const formatReportWindowLine = (
  report: Pick<PeriodReport, "period" | "anchor_date" | "is_complete" | "window_end">,
): string => {
  const range = formatPeriodRange(report.period, report.anchor_date)
  if (report.is_complete) return `周期 ${range} · 已结束`
  return `周期 ${range} · 进行中 · 数据截至 ${formatShanghaiDateTime(report.window_end)}`
}

/** 打印标题与导出文件名用的纯日期周期（不带星期）。 */
export const formatReportDateRange = (period: PeriodReportKind, anchor: string): string => {
  const start = normalizePeriodAnchor(period, anchor)
  if (!start) return "—"
  if (period === "MONTH") {
    const date = parseCalendarDate(start)
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0))
    return `${start} — ${formatCalendarDate(end)}`
  }
  return `${start} — ${addCalendarDays(start, 6)}`
}

/** 系统打印「另存为 PDF」的默认文件名（document.title）；只读报告快照。 */
export const formatReportExportTitle = (
  report: Pick<PeriodReport, "period" | "anchor_date">,
): string => {
  const start = normalizePeriodAnchor(report.period, report.anchor_date) || report.anchor_date
  if (report.period === "MONTH") return `JUFE-Algo_月报_${start.slice(0, 7)}`
  const end = addCalendarDays(start, 6)
  return end ? `JUFE-Algo_周报_${start}_${end}` : `JUFE-Algo_周报_${start}`
}

/** 范围行（屏幕汇总卡与 PDF 标题区同词）：excluded_platforms 非空才追加“不含 X”。 */
export const formatReportScopeLine = (scope: PeriodReportScope): string => {
  const base = `可统计成员 ${scope.eligible_members} 人 · 活跃成员 ${scope.active_members} 人`
  const excluded = scope.excluded_platforms
    .map((platform) => platformLabelOf(platform))
    .filter((label) => label !== "")
    .join("、")
  return excluded ? `${base} · 不含${excluded}` : base
}

/** PDF 标题区元信息：已结束不带数据截至；生成时刻只在这里出现。 */
export const formatReportPrintMeta = (
  report: Pick<PeriodReport, "is_complete" | "window_end" | "generated_at">,
): string => {
  const generated = `生成于 ${formatShanghaiDateTime(report.generated_at)}`
  if (report.is_complete) return `本期已结束 · ${generated}`
  return `本期进行中 · 数据截至 ${formatShanghaiDateTime(report.window_end)} · ${generated}`
}

const signedFixed = (value: number, digits: number): string => {
  const rounded = Number(value.toFixed(digits))
  const body = Math.abs(rounded).toFixed(digits)
  if (rounded > 0) return `+${body}`
  if (rounded < 0) return `-${body}`
  return body
}

/** 指标值：null → —（不当 0）；COUNT 整数、PERCENT 1 位+%、DECIMAL 1 位 */
export const formatMetricValue = (metric: Pick<ReportMetric, "value" | "unit">): string => {
  const value = metric.value
  if (!isFiniteNumber(value)) return "—"
  switch (metric.unit) {
    case "PERCENT":
      return `${value.toFixed(1)}%`
    case "DECIMAL":
      return value.toFixed(1)
    case "COUNT":
      return String(Math.round(value))
    default:
      return String(value)
  }
}

/** 指标变化：COUNT/DECIMAL 带相对变化百分比；PERCENT 用百分点；null 不显示 */
export const formatDelta = (metric: ReportMetric): string => {
  if (!isFiniteNumber(metric.delta_absolute)) return ""
  let text: string
  if (metric.unit === "PERCENT") {
    text = `${signedFixed(metric.delta_absolute, 1)} 个百分点`
  } else if (metric.unit === "COUNT") {
    text = signedFixed(metric.delta_absolute, 0)
  } else if (metric.unit === "DECIMAL") {
    text = signedFixed(metric.delta_absolute, 1)
  } else {
    text = signedFixed(metric.delta_absolute, 1)
  }
  if (isFiniteNumber(metric.delta_percent)) {
    text += `（${signedFixed(metric.delta_percent, 1)}%）`
  }
  return text
}

/** 指标下方的上期与变化行（如「上期 4000 · +321（+8.0%）」）；无上期/变化返回空串 */
export const formatMetricComparison = (metric: ReportMetric): string => {
  const parts: string[] = []
  if (isFiniteNumber(metric.previous)) {
    parts.push(`上期 ${formatMetricValue({ value: metric.previous, unit: metric.unit })}`)
  }
  const delta = formatDelta(metric)
  if (delta) parts.push(delta)
  return parts.join(" · ")
}

/** 表格单元格：null/undefined → —，其余原样展示（不重算/不加单位） */
export const formatCell = (value: string | null | undefined): string =>
  value === null || value === undefined ? "—" : value
