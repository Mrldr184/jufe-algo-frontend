/**
 * 首页六项统计的纯格式化逻辑（无 DOM）：六卡模型（AC 主态 + 提交备选）与对比文案。
 *
 * 数字、方向和百分比全部来自后端；这里只做展示文案：
 * - 缺失/非有限数显示「—」，绝不兜底成 0；
 * - 只有上期存在且变化百分比有效才展示箭头与百分比；上期为 0 或缺失时 hasDelta=false，只留中性说明；
 * - AC 与提交共用同一套对比格式化，仅 detail 里的名词不同；
 * - 千分位沿用全站可空计数口径。
 */
import { platformLabelOf } from "@/shared/utils/platform"
import { nullableCountText } from "@/shared/utils/nullable"
import type { DashboardMetrics, MetricComparison, MetricDirection } from "./api"

export type ComparisonTone = "ok" | "bad" | "neutral"
export type ComparisonDirection = MetricDirection | "NONE"

export interface ComparisonView {
  direction: ComparisonDirection
  /** 上期存在且变化百分比有效时才渲染箭头与百分比；上期为 0 / 缺失时为 false */
  hasDelta: boolean
  arrow: string
  percentText: string
  caption: string
  detail: string
  tone: ComparisonTone
}

/** 单张卡的指标展示：label / value / comparison 始终成套生成，切换时整组替换。 */
export interface MetricView {
  label: string
  value: number | null
  valueText: string
  comparison: ComparisonView | null
}

export type DashboardCardKey =
  "career-ac" | "career-solved" | "today-ac" | "year-ac" | "month-ac" | "week-ac"

export interface DashboardCardItem {
  key: DashboardCardKey
  kicker: string
  testId: string
  primary: MetricView
  /** 提交口径备选；「总题数」卡与旧后端的卡为 null */
  alternate: MetricView | null
}

export type MetricNoun = "AC" | "提交"

const ARROWS: Record<ComparisonDirection, string> = {
  UP: "↑",
  DOWN: "↓",
  FLAT: "→",
  NONE: "—",
}

const NOUN_PHRASE: Record<MetricNoun, string> = { AC: " AC ", 提交: "提交 " }

const percentTextOf = (percent: number): string => {
  // 四舍五入到 1 位后避免出现「-0.0%」
  const rounded = Math.abs(percent) < 0.05 ? 0 : percent
  const sign = rounded > 0 ? "+" : ""
  return sign + rounded.toFixed(1) + "%"
}

const toneOf = (direction: ComparisonDirection): ComparisonTone =>
  direction === "UP" ? "ok" : direction === "DOWN" ? "bad" : "neutral"

/** 周期对比 → 页脚展示；后端 direction / delta_percent 原样使用，不重算。 */
export const comparisonViewOf = (
  raw: MetricComparison | null | undefined,
  noun: MetricNoun = "AC",
): ComparisonView => {
  if (!raw || raw.previous === null || !Number.isFinite(raw.previous)) {
    return {
      direction: "NONE",
      hasDelta: false,
      arrow: "",
      percentText: "",
      caption: "上期数据不可用",
      detail: "上期数据不可用",
      tone: "neutral",
    }
  }
  const previous = raw.previous
  if (previous === 0) {
    return {
      direction: "NONE",
      hasDelta: false,
      arrow: "",
      percentText: "",
      caption: "较上期 0 次",
      detail: "上期" + NOUN_PHRASE[noun] + "0 次，未计算变化百分比",
      tone: "neutral",
    }
  }
  const percent = raw.deltaPercent
  const hasDelta = percent !== null && Number.isFinite(percent)
  const direction: ComparisonDirection = hasDelta ? (raw.direction ?? "NONE") : "NONE"
  return {
    direction,
    hasDelta,
    arrow: hasDelta ? ARROWS[direction] : "",
    percentText: hasDelta ? percentTextOf(percent) : "",
    caption: "较上期",
    detail: "上期" + NOUN_PHRASE[noun] + nullableCountText(previous) + " 次",
    tone: hasDelta ? toneOf(direction) : "neutral",
  }
}

const metricOf = (
  label: string,
  value: number | null,
  comparison: ComparisonView | null,
): MetricView => ({
  label,
  value,
  valueText: nullableCountText(value),
  comparison,
})

const plainMetric = (label: string, value: number | null): MetricView =>
  metricOf(label, value, null)

const periodMetric = (
  label: string,
  comparison: MetricComparison | null,
  noun: MetricNoun,
): MetricView => metricOf(label, comparison?.current ?? null, comparisonViewOf(comparison, noun))

const periodAlternate = (
  label: string,
  comparison: MetricComparison | null | undefined,
): MetricView => periodMetric(label, comparison ?? null, "提交")

/** 六张卡固定顺序：生涯 AC → 累计通过题 → 今日 → 本年 → 本月 → 本周。 */
export const buildDashboardCards = (metrics: DashboardMetrics): DashboardCardItem[] => {
  const submits = metrics.submits
  return [
    {
      key: "career-ac",
      kicker: "生涯",
      testId: "dashboard-career-ac",
      primary: plainMetric("累计 AC 次数", metrics.careerAcSubmits),
      alternate: submits ? plainMetric("累计提交次数", submits.career) : null,
    },
    {
      key: "career-solved",
      kicker: "总题数",
      testId: "dashboard-career-solved",
      primary: plainMetric("累计通过题", metrics.careerSolvedProblems),
      alternate: null,
    },
    {
      key: "today-ac",
      kicker: "今日",
      testId: "dashboard-today-ac",
      primary: plainMetric("今日 AC", metrics.todayAcSubmits),
      alternate: submits ? plainMetric("今日提交", submits.today) : null,
    },
    {
      key: "year-ac",
      kicker: "本年",
      testId: "dashboard-year-ac",
      primary: periodMetric("本年 AC", metrics.year, "AC"),
      alternate: submits ? periodAlternate("本年提交", submits.year) : null,
    },
    {
      key: "month-ac",
      kicker: "本月",
      testId: "dashboard-month-ac",
      primary: periodMetric("本月 AC", metrics.month, "AC"),
      alternate: submits ? periodAlternate("本月提交", submits.month) : null,
    },
    {
      key: "week-ac",
      kicker: "本周",
      testId: "dashboard-week-ac",
      primary: periodMetric("本周 AC", metrics.week, "AC"),
      alternate: submits ? periodAlternate("本周提交", submits.week) : null,
    },
  ]
}

const metricAria = (view: MetricView): string => {
  const base = view.label + " " + view.valueText
  if (!view.comparison) return base
  const comparison = view.comparison
  if (!comparison.hasDelta) return base + "，" + comparison.caption
  return base + "，" + comparison.caption + " " + comparison.percentText
}

/** 可访问名称同时给出两项指标与当前显示的那一项；总题数卡没有提交备选。 */
export const dashboardAriaLabel = (item: DashboardCardItem, showingAlternate = false): string => {
  if (!item.alternate) return item.kicker + "：" + metricAria(item.primary)
  const active = showingAlternate ? item.alternate : item.primary
  return (
    item.kicker +
    "：" +
    metricAria(item.primary) +
    "；" +
    metricAria(item.alternate) +
    "。当前显示" +
    active.label
  )
}

/** 时间窗与对比不含哪些平台（力扣无提交流水）；没有排除平台时返回空串。 */
export const availabilityNoteOf = (metrics: DashboardMetrics): string => {
  const labels = metrics.excludedPlatforms
    .map((platform) => platformLabelOf(platform))
    .filter(Boolean)
  if (!labels.length) return ""
  return (
    labels.join("、") +
    " 没有提交流水：今日、本年、本月、本周的 AC 次数、提交次数及较上期对比不含这些平台；生涯累计按其汇总快照计入。"
  )
}
