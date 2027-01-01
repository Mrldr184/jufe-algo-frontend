/** features/rank 公共出口 */
export { default as RankingTable } from "./components/RankingTable.vue"
export { useRankings } from "./useRankings"
export { useRankClasses } from "./useRankClasses"
export {
  firstQueryValue,
  tabFromQuery,
  useRankQuery,
  type QueryPatch,
  type RankTab,
} from "./useRankQuery"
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
  RANK_SCORE_TITLE,
  RANK_SCOPE_OPTION_TEXT,
  isInvalidCursorProblem,
  type RankScopeOption,
} from "./constants"
