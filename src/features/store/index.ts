/** features/store 公共出口（pages 只允许 import 本文件）。 */
export { default as PointsCard } from "./components/PointsCard.vue"
export { default as RuleTable } from "./components/RuleTable.vue"
export { default as RewardCard } from "./components/RewardCard.vue"
export { MONTHLY_POINT_RULES, POINT_BANDS, STORE_REWARDS, DEMO_POINTS, STORE_COVER } from "./data"
export { formatPoints, canRedeem, missingPoints } from "./format"
export type { StoreReward, MonthlyPointRule, PointBand } from "./types"
