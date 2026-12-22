/**
 * features/home 公共出口（pages 只允许 import 本文件）。
 *
 * 首页 = 我的数据统计（六卡）+ 年度热力图 + 全站排行榜 + 公告 + 我的提交 + 平台最近比赛。
 * 页面只负责编排顺序；每张卡在自己的目录里完成取数与五态，页面不发请求。
 */
export { default as DashboardCard } from "./dashboard/DashboardCard.vue"
export { default as HomeHeatmapCard } from "./heatmap/HomeHeatmapCard.vue"
export { default as HomeRankingCard } from "./ranking/HomeRankingCard.vue"
export { default as AnnouncementsCard } from "./announcements/AnnouncementsCard.vue"
export { default as RecentSubmissionsCard } from "./submissions/RecentSubmissionsCard.vue"
export { default as RecentContestsCard } from "./contests/RecentContestsCard.vue"
export { default as HomeOnboarding } from "./onboarding/OnboardingBar.vue"
export { ONBOARDING_DISMISSED_KEY, useOnboarding } from "./onboarding/useOnboarding"
export {
  fetchDashboardMetrics,
  type DashboardMetrics,
  type MetricComparison,
  type MetricDirection,
} from "./dashboard/api"
export { useDashboard } from "./dashboard/useDashboard"
export {
  buildDashboardCards,
  comparisonViewOf,
  availabilityNoteOf,
  dashboardAriaLabel,
  type DashboardCardItem,
  type ComparisonView,
} from "./dashboard/format"
export { fetchLatestBulletins, LATEST_BULLETIN_LIMIT } from "./announcements/api"
export { useAnnouncements } from "./announcements/useAnnouncements"
export {
  fetchRecentSubmissions,
  RECENT_SUBMISSION_LIMIT,
  type RecentSubmissions,
} from "./submissions/api"
export { useRecentSubmissions } from "./submissions/useRecentSubmissions"
export { fetchRecentContests, RECENT_CONTEST_LIMIT } from "./contests/api"
export { useRecentContests } from "./contests/useRecentContests"
export { fetchYearHeatmap, heatmapYearRange, heatmapYears } from "./heatmap/api"
export { useHomeHeatmap } from "./heatmap/useHomeHeatmap"
export { fetchHomeRanking, HOME_RANKING_LIMIT, type HomeRankingRow } from "./ranking/api"
export { useHomeRanking } from "./ranking/useHomeRanking"
