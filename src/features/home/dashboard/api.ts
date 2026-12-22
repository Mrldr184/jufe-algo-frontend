/**
 * 首页「我的数据统计」取数（OJD）：一次请求拿六项与周期对比。
 *
 * 契约：GET /api/users/{id}/statistics/overview
 * - 生涯：累计 AC 次数 / 累计通过题数（含力扣汇总快照）；
 * - 今日：今日 AC 次数（Asia/Shanghai，自然日至今）；
 * - 本年 / 本月 / 本周：本期 AC 次数 + 上一完整周期 AC 次数 / 变化 / 方向；
 * - 窗口统计与对比不含力扣（没有提交流水），availability 原样带出给卡片说明。
 *
 * 契约字段一到领域模型就改驼峰并保留 null 语义（缺失不兜底成 0）；
 * 百分比与方向全部来自后端，前端不重算。
 */
import { fetchUserStatisticsOverview, type ApiResult, type Platform } from "@/features/stats"

export type MetricDirection = "UP" | "DOWN" | "FLAT"

export interface MetricComparison {
  /** 本期至今 AC 次数 */
  acSubmits: number | null
  /** 上一完整周期 AC 次数 */
  previousAcSubmits: number | null
  /** 本期 - 上期（后端给出） */
  delta: number | null
  /** 变化百分比；上期为 0 时后端给 null */
  deltaPercent: number | null
  direction: MetricDirection | null
}

export interface DashboardMetrics {
  careerAcSubmits: number | null
  careerSolvedProblems: number | null
  todayAcSubmits: number | null
  year: MetricComparison | null
  month: MetricComparison | null
  week: MetricComparison | null
  /** 时间窗与对比排除的平台（力扣无提交流水），用于显式说明 */
  excludedPlatforms: Platform[]
}

const PLATFORMS: readonly Platform[] = [
  "ATCODER",
  "CODEFORCES",
  "NOWCODER",
  "LUOGU",
  "QOJ",
  "LEETCODE",
]

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null

const directionOf = (value: unknown): MetricDirection | null =>
  value === "UP" || value === "DOWN" || value === "FLAT" ? value : null

const comparisonOf = (value: unknown): MetricComparison | null => {
  const raw = asRecord(value)
  if (!raw) return null
  return {
    acSubmits: finiteOrNull(raw.ac_submits),
    previousAcSubmits: finiteOrNull(raw.previous_ac_submits),
    delta: finiteOrNull(raw.delta),
    deltaPercent: finiteOrNull(raw.delta_percent),
    direction: directionOf(raw.direction),
  }
}

const excludedPlatformsOf = (value: unknown): Platform[] => {
  const raw = asRecord(value)
  if (!raw || !Array.isArray(raw.excluded_platforms)) return []
  const seen = new Set<Platform>()
  for (const item of raw.excluded_platforms) {
    if (typeof item === "string" && (PLATFORMS as readonly string[]).includes(item)) {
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
      year: comparisonOf(raw.year),
      month: comparisonOf(raw.month),
      week: comparisonOf(raw.week),
      excludedPlatforms: excludedPlatformsOf(raw.availability),
    },
    problem: null,
  }
}
