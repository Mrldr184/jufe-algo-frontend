/**
 * 首页年度热力图取数（OJD）：按整年区间 + 提交/AC 模式请求。
 * 契约允许区间最长 366 天（含首尾），整年（365/366 天）合法。
 */
import { fetchUserHeatmap, type ApiResult, type Heatmap, type HeatmapMode } from "@/features/stats"
import { shanghaiDateParts } from "@/shared/utils/date"

export const DEFAULT_HEATMAP_MODE: HeatmapMode = "SUBMIT"

/** 可选年份：今年与去年 */
export const heatmapYears = (now: Date = new Date()): [number, number] => {
  const year = shanghaiDateParts(now).year
  return [year, year - 1]
}

/** 某年的完整自然年区间（YYYY-01-01 ~ YYYY-12-31） */
export const heatmapYearRange = (year: number): { from: string; to: string } => ({
  from: year + "-01-01",
  to: year + "-12-31",
})

export const fetchYearHeatmap = async (
  userId: string,
  query: { year: number; mode: HeatmapMode },
): Promise<ApiResult<Heatmap>> =>
  fetchUserHeatmap(userId, { ...heatmapYearRange(query.year), mode: query.mode })
