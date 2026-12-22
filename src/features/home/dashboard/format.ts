/**
 * 首页六项统计的纯格式化逻辑（无 DOM）。
 *
 * 数字、方向和百分比全部来自后端；这里只做展示文案：
 * - 缺失/非有限数显示「—」，绝不兜底成 0；
 * - 上期为 0 时 delta_percent 是 null → 显示「—」并注明「较上期 0 次」，不出现 NaN / Infinity；
 * - 千分位沿用全站可空计数口径。
 */
import { platformLabelOf } from "@/shared/utils/platform"
import { nullableCountText, UNAVAILABLE_TEXT } from "@/shared/utils/nullable"
import type { DashboardMetrics, MetricComparison, MetricDirection } from "./api"

export type ComparisonTone = "ok" | "bad" | "neutral"
export type ComparisonDirection = MetricDirection | "NONE"

export interface ComparisonView {
  direction: ComparisonDirection
  arrow: string
  percentText: string
  caption: string
  detail: string
  tone: ComparisonTone
}

export interface DashboardCardItem {
  key: "career-ac" | "career-solved" | "today-ac" | "year-ac" | "month-ac" | "week-ac"
  kicker: string
  label: string
  testId: string
  value: number | null
  valueText: string
  comparison: ComparisonView | null
}

const ARROWS: Record<ComparisonDirection, string> = {
  UP: "↑",
  DOWN: "↓",
  FLAT: "→",
  NONE: "—",
}

const percentTextOf = (raw: MetricComparison): string => {
  const percent = raw.deltaPercent
  if (percent === null || !Number.isFinite(percent)) return UNAVAILABLE_TEXT
  // 四舍五入到 1 位后避免出现「-0.0%」
  const rounded = Math.abs(percent) < 0.05 ? 0 : percent
  const sign = rounded > 0 ? "+" : ""
  return sign + rounded.toFixed(1) + "%"
}

/** 周期对比 → 页脚展示；后端 direction / delta_percent 原样使用，不重算。 */
export const comparisonViewOf = (raw: MetricComparison | null | undefined): ComparisonView => {
  if (!raw) {
    return {
      direction: "NONE",
      arrow: ARROWS.NONE,
      percentText: UNAVAILABLE_TEXT,
      caption: "较上期",
      detail: "上期数据不可用",
      tone: "neutral",
    }
  }
  const direction: ComparisonDirection = raw.direction ?? "NONE"
  const previous = raw.previousAcSubmits
  const previousZero = previous === 0
  const caption = previousZero ? "较上期 0 次" : "较上期"
  const detail = previousZero
    ? "上期 AC 0 次，未计算变化百分比"
    : "上期 AC " + nullableCountText(previous) + " 次"
  return {
    direction,
    arrow: ARROWS[direction],
    percentText: percentTextOf(raw),
    caption,
    detail,
    tone: direction === "UP" ? "ok" : direction === "DOWN" ? "bad" : "neutral",
  }
}

const staticCard = (
  key: DashboardCardItem["key"],
  kicker: string,
  label: string,
  testId: string,
  value: number | null,
): DashboardCardItem => ({
  key,
  kicker,
  label,
  testId,
  value,
  valueText: nullableCountText(value),
  comparison: null,
})

const periodCard = (
  key: DashboardCardItem["key"],
  kicker: string,
  label: string,
  testId: string,
  comparison: MetricComparison | null,
): DashboardCardItem => {
  const value = comparison?.acSubmits ?? null
  return {
    key,
    kicker,
    label,
    testId,
    value,
    valueText: nullableCountText(value),
    comparison: comparisonViewOf(comparison),
  }
}

/** 六张卡固定顺序：生涯 AC → 累计通过题 → 今日 → 本年 → 本月 → 本周。 */
export const buildDashboardCards = (metrics: DashboardMetrics): DashboardCardItem[] => [
  staticCard("career-ac", "生涯", "累计 AC 次数", "dashboard-career-ac", metrics.careerAcSubmits),
  staticCard(
    "career-solved",
    "总题数",
    "累计通过题",
    "dashboard-career-solved",
    metrics.careerSolvedProblems,
  ),
  staticCard("today-ac", "今日", "今日 AC", "dashboard-today-ac", metrics.todayAcSubmits),
  periodCard("year-ac", "本年", "本年 AC", "dashboard-year-ac", metrics.year),
  periodCard("month-ac", "本月", "本月 AC", "dashboard-month-ac", metrics.month),
  periodCard("week-ac", "本周", "本周 AC", "dashboard-week-ac", metrics.week),
]

export const dashboardAriaLabel = (item: DashboardCardItem): string => {
  const base = item.kicker + " " + item.label + "：" + item.valueText
  if (!item.comparison) return base
  return base + "，" + item.comparison.caption + " " + item.comparison.percentText
}

/** 时间窗与对比不含哪些平台（力扣无提交流水）；没有排除平台时返回空串。 */
export const availabilityNoteOf = (metrics: DashboardMetrics): string => {
  const labels = metrics.excludedPlatforms
    .map((platform) => platformLabelOf(platform))
    .filter(Boolean)
  if (!labels.length) return ""
  return (
    labels.join("、") +
    " 没有提交流水：今日、本年、本月、本周的 AC 次数及较上期对比不含这些平台；生涯累计按其汇总快照计入。"
  )
}
