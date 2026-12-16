/** features/rank 公共出口 */
export { default as RankingTable } from "./components/RankingTable.vue"
export { default as TitleBadge } from "./components/TitleBadge.vue"
export { default as TitleEmblem } from "./components/TitleEmblem.vue"
export { default as TitlePicker } from "./components/TitlePicker.vue"
export { useRankings } from "./useRankings"
export {
  GROWTH_TITLES,
  ROLE_TITLES,
  growthTitleForScore,
  titleForUser,
  isRoleKey,
  type GrowthTitle,
  type RoleTitle,
  type RoleKey,
  type TitleLike,
  type TitleTone,
  type TitleIcon,
} from "./titles"
export { readTitleDisplay, writeTitleDisplay, type TitleDisplay } from "./titleDisplay"
export {
  availableTitleOptions,
  mergeCareerScore,
  readTitlePreference,
  writeTitlePreference,
  titleForKey,
  type TitleOption,
} from "./titlePreference"
export {
  fetchRankings,
  fetchMyClassScope,
  findMyTeamScope,
  type RankingsPage,
  type RankingRow,
  type RankingScope,
  type RankingPeriod,
  type RankingsQuery,
  type RankingScopeTarget,
  type ApiResult,
} from "./api"
export {
  rankScopeText,
  rankPeriodText,
  RANK_SCOPES,
  RANK_PERIODS,
  RANK_SCORE_TITLE,
  RANK_SCOPE_OPTION_TEXT,
  isInvalidCursorProblem,
  type RankScopeOption,
} from "./constants"
