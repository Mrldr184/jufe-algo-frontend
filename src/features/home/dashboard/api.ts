/**
 * 首页「我的数据统计」取数（OJD）：一次请求拿六项、周期 AC 对比与提交次数。
 *
 * 契约：GET /api/users/{id}/statistics/overview
 * - 生涯：累计 AC 次数 / 累计通过题数 / 累计提交次数（含力扣汇总快照）；
 * - 今日：今日 AC 次数、今日提交次数（Asia/Shanghai，自然日至今，不含力扣）；
 * - 本年 / 本月 / 本周：本期 AC / 提交次数 + 上一完整周期对比（不含力扣）；
 * - 窗口统计与对比不含力扣（没有提交流水），availability 原样带出给卡片说明。
 *
 * 契约字段一到领域模型就改驼峰并保留 null 语义（缺失不兜底成 0）；
 * 百分比与方向全部来自后端，前端不重算。旧后端缺 submits 时整组为 null（AC-only）。
 */
import { fetchUserStatisticsOverview, type ApiResult, type Platform } from "@/features/stats"
import { PLATFORM_ORDER_UPPER } from "@/shared/utils/platform"

export type MetricDirection = "UP" | "DOWN" | "FLAT"

/** 一个周期（或一个口径）的当前值 / 上期值对比；AC 与提交共用同一形状。 */
export interface MetricComparison {
  /** 本期至今的值（AC 次数或提交次数） */
  current: number | null
  /** 上一完整周期的值 */
  previous: number | null
  /** 本期 - 上期（后端给出） */
  delta: number | null
  /** 变化百分比；上期为 0 时后端给 null */
  deltaPercent: number | null
  direction: MetricDirection | null
}

/** 提交次数总览：career 含力扣快照，窗口只数提交流水（不含力扣，与 /statistics 同源）。 */
export interface DashboardSubmits {
  career: number | null
  today: number | null
  year: MetricComparison | null
  month: MetricComparison | null
  week: MetricComparison | null
}

export interface DashboardMetrics {
  careerAcSubmits: number | null
  careerSolvedProblems: number | null
  todayAcSubmits: number | null
  year: MetricComparison | null
  month: MetricComparison | null
  week: MetricComparison | null
  /** 旧后端缺 submits 时为 null，五张可切换卡按 AC-only 展示 */
  submits: DashboardSubmits | null
  /** 时间窗与对比排除的平台（力扣无提交流水），用于显式说明 */
  excludedPlatforms: Platform[]
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null

const directionOf = (value: unknown): MetricDirection | null =>
  value === "UP" || value === "DOWN" || value === "FLAT" ? value : null

/** AC 对比与提交对比字段名不同，解析规则（null / 非有限数 / 缺上期不算百分比）只写一份。 */
const comparisonOf = (
  value: unknown,
  currentKey: string,
  previousKey: string,
): MetricComparison | null => {
  const raw = asRecord(value)
  if (!raw) return null
  const previous = finiteOrNull(raw[previousKey])
  return {
    current: finiteOrNull(raw[currentKey]),
    previous,
    delta: finiteOrNull(raw.delta),
    deltaPercent: previous === null ? null : finiteOrNull(raw.delta_percent),
    direction: directionOf(raw.direction),
  }
}

const acComparisonOf = (value: unknown): MetricComparison | null =>
  comparisonOf(value, "ac_submits", "previous_ac_submits")

const submitComparisonOf = (value: unknown): MetricComparison | null =>
  comparisonOf(value, "submits", "previous_submits")

/** 旧后端没有 submits 时整组为 null；新后端里个别字段缺失只让该字段为 null。 */
const submitsOf = (value: unknown): DashboardSubmits | null => {
  const raw = asRecord(value)
  if (!raw) return null
  return {
    career: finiteOrNull(raw.career),
    today: finiteOrNull(raw.today),
    year: submitComparisonOf(raw.year),
    month: submitComparisonOf(raw.month),
    week: submitComparisonOf(raw.week),
  }
}

const excludedPlatformsOf = (value: unknown): Platform[] => {
  const raw = asRecord(value)
  if (!raw || !Array.isArray(raw.excluded_platforms)) return []
  const seen = new Set<Platform>()
  for (const item of raw.excluded_platforms) {
    if (typeof item === "string" && (PLATFORM_ORDER_UPPER as readonly string[]).includes(item)) {
      seen.add(item as Platform)
    }
  }
  return [...seen]
}

/** 统计总览 → 首页六项领域模型；单次请求，字段缺失保留 null。 */
export const fetchDashboardMetrics = async (
  userId: string,
): Promise<ApiResult<DashboardMetrics>> => {
  const result = await fetchUserStatisticsOverview(userId)
  if (result.problem) return { data: null, problem: result.problem }
  if (!result.data) return { data: null, problem: null }
  const raw = result.data as unknown as Record<string, unknown>
  return {
    data: {
      careerAcSubmits: finiteOrNull(raw.career_ac_submits),
      careerSolvedProblems: finiteOrNull(raw.career_solved_problems),
      todayAcSubmits: finiteOrNull(raw.today_ac_submits),
      year: acComparisonOf(raw.year),
      month: acComparisonOf(raw.month),
      week: acComparisonOf(raw.week),
      submits: submitsOf(raw.submits),
      excludedPlatforms: excludedPlatformsOf(raw.availability),
    },
    problem: null,
  }
}
