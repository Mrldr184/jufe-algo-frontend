import { computed, ref, watch, type Ref } from "vue"
import type { RouteLocationNormalizedLoaded } from "vue-router"
import { listClasses, type AdminClass, type AdminClassesPage } from "@/features/admin-classes"
import { useRankings } from "./useRankings"
import { fetchClassStatistics, type ClassStatistics } from "@/features/stats"
import { problemMessage } from "@/shared/api/problem"
import { useRequest } from "@/shared/composables/useRequest"
import { platformLabelOf } from "@/shared/utils/platform"
import { firstQueryValue, type QueryPatch, type RankTab } from "./useRankQuery"

/** 排行榜「班级总览」页签状态：懒加载班级列表、切班竞态丢弃、统计与班内榜刷新。 */
export function useRankClasses(options: {
  route: RouteLocationNormalizedLoaded
  tab: Ref<RankTab>
  initialTab: RankTab
  isRankRoute: () => boolean
  replaceQuery: (updates: QueryPatch) => void
}) {
  const { route, tab, initialTab, isRankRoute, replaceQuery } = options

  const classesReq = useRequest<AdminClassesPage>({
    initialLoading: initialTab === "classes",
    clearOnError: false,
    errorTextOf: (problem) => (problem.status === 403 ? "" : problemMessage(problem)),
  })
  const {
    data: classesData,
    loading: classesLoading,
    errorText: classesError,
    run: runClasses,
  } = classesReq
  const classes = computed<AdminClass[]>(() => classesData.value?.items ?? [])
  const classesHasMore = computed(() => Boolean(classesData.value?.next))
  const classesForbidden = ref(false)
  const selectedId = ref("")
  let requestedClassId = initialTab === "classes" ? firstQueryValue(route.query?.class) : ""
  let classesStarted = false

  const statsReq = useRequest<ClassStatistics>()
  const {
    data: stats,
    loading: statsLoading,
    errorText: statsError,
    run: runStats,
    reset: resetStats,
  } = statsReq
  const statsClassId = ref("")

  const classBoard = useRankings()
  const {
    rows: classRankRowsRaw,
    myRank: classRankMyRank,
    loading: classRankLoading,
    errorText: classRankError,
    hasNext: classRankHasNext,
    hasPrev: classRankHasPrev,
    depth: classRankDepth,
    applyFilters: applyClassFilters,
    refresh: refreshClassRank,
    goNext: classRankGoNext,
    goPrev: classRankGoPrev,
    clear: clearClassBoard,
  } = classBoard

  const classRankRows = computed(
    () => classRankRowsRaw.value as unknown as Record<string, unknown>[],
  )
  const statsClass = computed(
    () => classes.value.find((item) => item.id === statsClassId.value) ?? null,
  )
  const classListSummary = computed(() =>
    classesHasMore.value
      ? "显示前 " + classes.value.length + " 个在用班级"
      : "共 " + classes.value.length + " 个在用班级",
  )
  const statsNote = computed(() => {
    const excluded = stats.value?.availability?.excluded_platforms ?? []
    if (!excluded.length) return ""
    return (
      excluded.map((item) => platformLabelOf(item)).join("、") +
      "没有每日 AC 明细，今日/本周聚合不含这些平台。"
    )
  })

  const resetClassPanels = (): void => {
    resetStats()
    statsClassId.value = ""
    clearClassBoard()
  }

  const loadStats = async (classId: string): Promise<void> => {
    if (!classId) return
    const outcome = await runStats(() => fetchClassStatistics(classId))
    if (outcome.stale || classId !== selectedId.value) return
    if (outcome.problem) {
      statsClassId.value = ""
      return
    }
    statsClassId.value = classId
  }

  const retryStats = (): void => {
    if (selectedId.value) void loadStats(selectedId.value)
  }

  const loadClassRanking = async (classId: string): Promise<void> => {
    if (!classId) return
    await applyClassFilters({ scope: "CLASS", scopeId: classId, period: "CAREER" })
  }

  const retryClassRanking = (): void => {
    if (selectedId.value) void loadClassRanking(selectedId.value)
  }

  // 选中班级才发统计与班内榜；清空选择时作废旧请求并清空两块内容
  watch(
    selectedId,
    (classId) => {
      if (!classId) {
        resetClassPanels()
        return
      }
      void loadStats(classId)
      void loadClassRanking(classId)
    },
    { flush: "sync" },
  )

  const fetchClasses = async (): Promise<boolean> => {
    classesForbidden.value = false
    const outcome = await runClasses(() => listClasses({ limit: 100, status: "ACTIVE" }))
    if (outcome.stale) return false
    if (outcome.problem) {
      if (outcome.problem.status === 403) {
        classesReq.data.value = null
        classesForbidden.value = true
        requestedClassId = ""
        if (selectedId.value) selectedId.value = ""
        else resetClassPanels()
      }
      return false
    }
    return true
  }

  const reconcileClassSelection = (): void => {
    if (!isRankRoute()) return
    if (!classes.value.length) {
      requestedClassId = ""
      if (selectedId.value) selectedId.value = ""
      else resetClassPanels()
      return
    }
    const next =
      requestedClassId && classes.value.some((item) => item.id === requestedClassId)
        ? requestedClassId
        : classes.value[0]!.id
    requestedClassId = next
    if (selectedId.value !== next) selectedId.value = next
    if (
      firstQueryValue(route.query?.tab) !== "classes" ||
      firstQueryValue(route.query?.class) !== next
    ) {
      replaceQuery({ tab: "classes", class: next })
    }
  }

  const syncClassList = async (): Promise<boolean> => {
    const ok = await fetchClasses()
    if (ok && isRankRoute() && tab.value === "classes") reconcileClassSelection()
    return ok
  }

  const ensureClasses = (): void => {
    if (classesStarted) return
    classesStarted = true
    void syncClassList()
  }

  const reloadClasses = (): void => {
    void syncClassList()
  }

  const activateClasses = (): void => {
    ensureClasses()
    if (classes.value.length) reconcileClassSelection()
  }

  const selectClass = (classId: string): void => {
    if (!classes.value.some((item) => item.id === classId)) return
    requestedClassId = classId
    if (selectedId.value !== classId) selectedId.value = classId
    if (
      firstQueryValue(route.query?.tab) !== "classes" ||
      firstQueryValue(route.query?.class) !== classId
    ) {
      replaceQuery({ tab: "classes", class: classId })
    }
  }

  const refreshClassesTab = async (): Promise<void> => {
    const before = selectedId.value
    const ok = await syncClassList()
    if (!ok || !isRankRoute() || tab.value !== "classes" || !selectedId.value) return
    // 选中项变了由 watch(selectedId) 触发加载；没变则手动刷新统计与班内榜
    if (selectedId.value === before) {
      void loadStats(selectedId.value)
      void refreshClassRank()
    }
  }

  /** 切到班级总览：沿用当前选中项，并把 tab/class 写回 query。 */
  const enterClassesTab = (): void => {
    requestedClassId = selectedId.value
    replaceQuery({ tab: "classes", class: selectedId.value || null })
    activateClasses()
  }

  /** 外部 query 指向班级总览时，以 query 里的 class 为准。 */
  const activateFromQuery = (rawClass: string): void => {
    requestedClassId = rawClass
    activateClasses()
  }

  return {
    classes,
    classesLoading,
    classesError,
    classesForbidden,
    classesHasMore,
    selectedId,
    stats,
    statsClass,
    statsLoading,
    statsError,
    classListSummary,
    statsNote,
    classRankRows,
    classRankMyRank,
    classRankLoading,
    classRankError,
    classRankHasNext,
    classRankHasPrev,
    classRankDepth,
    retryStats,
    retryClassRanking,
    classRankGoNext,
    classRankGoPrev,
    reloadClasses,
    selectClass,
    ensureClasses,
    refreshClassesTab,
    enterClassesTab,
    activateFromQuery,
  }
}
