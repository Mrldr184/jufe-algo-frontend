/** features/contest 公共出口 */
export { default as ContestTable } from "./components/ContestTable.vue"
export { default as ContestMatrixTable } from "./components/ContestMatrixTable.vue"
export { default as ContestCalendarTable } from "./components/ContestCalendarTable.vue"
export { default as ContestFilterBar } from "./components/ContestFilterBar.vue"
export { default as ContestCard } from "./components/ContestCard.vue"
export { default as ContestCardList } from "./components/ContestCardList.vue"
export { default as ContestCalendarFilterBar } from "./components/ContestCalendarFilterBar.vue"
export { default as ContestCalendarList } from "./components/ContestCalendarList.vue"
export { useContests } from "./useContests"
export { useContestCalendar, defaultCalendarRange } from "./useContestCalendar"
export { useContestFilters, CONTEST_SEARCH_DEBOUNCE_MS } from "./useContestFilters"
export {
  fetchContests,
  fetchContestMatrix,
  fetchContestCalendar,
  type Contest,
  type ContestsPage,
  type ContestPhase,
  type ContestMatrix,
  type ContestMatrixRow,
  type CalendarEntry,
  type ContestCalendarPage,
  type ContestsQuery,
  type CalendarQuery,
  type ApiResult,
} from "./api"
export {
  contestPhaseText,
  contestPhaseTone,
  contestDurationText,
  contestTimeRangeText,
  contestTotalCountText,
  contestRankText,
  contestAcText,
  hasContestParticipation,
  CONTEST_PHASES,
  OFFICIAL_RANK_UNAVAILABLE_NOTE,
} from "./constants"
export {
  CONTEST_PLATFORM_FILTERS,
  CONTEST_TIME_PRESETS,
  contestTimePresetRange,
  contestCustomRangeError,
  shanghaiContestDateRange,
  isValidContestDate,
  type ContestPlatformValue,
  type ContestTimePreset,
  type ContestTimeRange,
  type ContestQueryPatch,
} from "./filters"
