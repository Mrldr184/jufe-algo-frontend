/**
 * features/stats 公共出口（pages 只允许 import 本文件）。
 * 纯展示组件留在本域；无域逻辑的热力图/日期/verdict 纯函数在 shared/utils。
 */
export { default as HeatmapCard } from "./components/HeatmapCard.vue"
export { default as LeetCodeSummaryBar } from "./components/LeetCodeSummaryBar.vue"
export { default as StatsSummaryCard } from "./components/StatsSummaryCard.vue"
export { default as PlatformStatsCard } from "./components/PlatformStatsCard.vue"
export { default as StatsHeatmapCard } from "./components/StatsHeatmapCard.vue"
export { default as AchievementCard } from "./components/AchievementCard.vue"
export { useUserStats, defaultHeatmapRange } from "./useUserStats"
export { useLeetCodeSummary } from "./useLeetCodeSummary"
export { LEETCODE_PLATFORM, leetcodeSummaryOf, type LeetCodeSummary } from "./leetcodeSummary"
export { useSubmissions } from "./useSubmissions"
export { useAchievements } from "./useAchievements"
export {
  combineAchievements,
  filterAchievements,
  sortAchievements,
  type WallAchievement,
  type CategoryFilter,
  type StatusFilter,
  type RarityFilter,
  type SortMode,
} from "./achievements"
export {
  PUBLIC_ACHIEVEMENT_META,
  PUBLIC_META_BY_KEY,
  CATEGORY_LABEL,
  RARITY_LABEL,
  CATEGORY_OPTIONS,
  STATUS_OPTIONS,
  RARITY_OPTIONS,
  type AchievementCategory,
  type AchievementRarity,
  type AchievementMeta,
} from "./achievementsMeta"
export { normalizeVerdict, type VerdictDisplay, type VerdictTone } from "./components/verdict"
export {
  fetchUserStatistics,
  fetchUserStatisticsOverview,
  fetchUserHeatmap,
  fetchUserPlatformStats,
  fetchSubmissions,
  fetchClassStatistics,
  fetchClassBrief,
  fetchAchievements,
  type AchievementItem,
  type AchievementsResponse,
  type UserStatistics,
  type UserStatisticsOverview,
  type StatisticsPeriodComparison,
  type StatisticsChangeDirection,
  type StatsPeriod,
  type StatisticsAvailability,
  type Heatmap,
  type HeatmapMode,
  type Platform,
  type PlatformStatistics,
  type PlatformStatisticsList,
  type ClassStatistics,
  type ClassMemberRow,
  type DailyActivityPoint,
  type ClassTeamSummary,
  type Submission,
  type SubmissionsPage,
  type SubmissionAvailability,
  type SubmissionsQuery,
  type Verdict,
  type ApiResult,
} from "./api"
export {
  UNAVAILABLE_TEXT,
  AGGREGATE_ONLY_TEXT,
  nullableCountText,
  availabilityNote,
  heatmapAcUnavailable,
  excludedPlatformLabels,
} from "./availability"
