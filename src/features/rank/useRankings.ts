/**
 * 排行榜状态：cursor 翻页 + 五态 + 非法游标恢复 + 范围下拉选项。
 *
 * 关键点：
 * - **只用 cursor 翻页**（绝不 offset）；后端对坏游标返回 400 时不静默失败，
 *   清掉游标栈、给人话提示，并保留「重试」入口（重试 = 回到第一页重新取）；
 * - 范围选项来自「我」的数据：全站恒有；我的班级 / 我的团队拿不到就不进下拉，
 *   不摆一个选了必然报错的壳。
 */
import { computed, ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import {
  fetchMyClassScope,
  fetchRankings,
  findMyTeamScope,
  type RankingsPage,
  type RankingRow,
  type RankingScope,
  type RankingScopeTarget,
  type RankingPeriod,
} from "./api"
import { RANK_SCOPE_OPTION_TEXT, isInvalidCursorProblem, type RankScopeOption } from "./constants"
import { problemMessage } from "@/shared/api/problem"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"

const cursorOfLink = (link: string | undefined): string | undefined => {
  if (!link) return undefined
  const index = link.indexOf("cursor=")
  return index < 0 ? undefined : link.slice(index + "cursor=".length)
}

export const useRankings = () => {
  const auth = useAuthStore()
  const scope = ref<RankingScope>("GLOBAL")
  const scopeId = ref<string>("")
  const period = ref<RankingPeriod>("CAREER")

  const myClass = ref<RankingScopeTarget | null>(null)
  const myTeam = ref<RankingScopeTarget | null>(null)
  const scopeOptionsLoading = ref(false)

  const rows = ref<RankingRow[]>([])
  const page = ref<RankingsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  /** 游标失效提示（与普通错误分开，便于页面给「重试」按钮） */
  const cursorError = ref(false)

  /**
   * 榜单快照的生成时间（契约 required）。抓取与插件同步都有延迟，页面要如实说
   * 「数据生成于 X」，不能暗示这是实时值。
   */
  const generatedAt = computed(() => page.value?.generated_at ?? null)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  /** 下拉只列拿得到的范围：全站 → 我的班级 → 我的团队 */
  const scopeOptions = computed<RankScopeOption[]>(() => {
    const options: RankScopeOption[] = [
      { value: "GLOBAL", label: RANK_SCOPE_OPTION_TEXT.GLOBAL, scopeId: "" },
    ]
    if (myClass.value) {
      options.push({
        value: "CLASS",
        label: RANK_SCOPE_OPTION_TEXT.CLASS,
        scopeId: myClass.value.id,
      })
    }
    if (myTeam.value) {
      options.push({
        value: "TEAM",
        label: RANK_SCOPE_OPTION_TEXT.TEAM,
        scopeId: myTeam.value.id,
      })
    }
    return options
  })

  const baseQuery = () => ({
    scope: scope.value,
    period: period.value,
    limit: 20,
    ...(scope.value === "GLOBAL" ? {} : scopeId.value ? { scope_id: scopeId.value } : {}),
  })

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    cursorError.value = false
    const result = await fetchRankings({ ...baseQuery(), ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      // 只有「带着游标翻页」时的 400 才算游标失效；
      // 400 INVALID_ARGUMENT 也可能是 scope/scope_id 组合非法（那是参数错误，不是游标问题）。
      if (cursor && isInvalidCursorProblem(result.problem)) {
        cursorError.value = true
        trail.value = trailReset()
        errorText.value = "翻页位置已失效（榜单可能已刷新），已回到第一页，请重试。"
      }
      return
    }
    rows.value = result.data?.items ?? []
    page.value = result.data
  }

  const refresh = async (): Promise<void> => load(cursorOfLink(trail.value.current))

  /**
   * 拉「我」的班级 / 团队候选。任一项取不到就当作没有该项（不报错、不占位）；
   * 当前选中项恰好失效时退回全站，避免停在必然 400 的组合上。
   */
  const loadScopeOptions = async (): Promise<void> => {
    const userId = auth.user?.id
    if (!userId) {
      myClass.value = null
      myTeam.value = null
      return
    }
    scopeOptionsLoading.value = true
    const [classResult, teamResult] = await Promise.all([
      fetchMyClassScope(userId),
      findMyTeamScope(),
    ])
    scopeOptionsLoading.value = false
    myClass.value = classResult.problem ? null : classResult.data
    myTeam.value = teamResult.problem ? null : teamResult.data
    if (scope.value === "CLASS" && !myClass.value) {
      scope.value = "GLOBAL"
      scopeId.value = ""
    }
    if (scope.value === "TEAM" && !myTeam.value) {
      scope.value = "GLOBAL"
      scopeId.value = ""
    }
  }

  /** 换 scope/period：回到第一页 */
  const applyFilters = async (next: {
    scope?: RankingScope
    scopeId?: string
    period?: RankingPeriod
  }): Promise<void> => {
    if (next.scope) scope.value = next.scope
    if (next.scopeId !== undefined) scopeId.value = next.scopeId
    if (next.period) period.value = next.period
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    trail.value = trailBack(trail.value)
    await load(cursorOfLink(trail.value.current))
  }

  /** 非法游标后的恢复：回第一页 */
  const recover = async (): Promise<void> => {
    trail.value = trailReset()
    cursorError.value = false
    await load()
  }

  return {
    scope,
    scopeId,
    period,
    myClass,
    myTeam,
    scopeOptions,
    scopeOptionsLoading,
    rows,
    page,
    generatedAt,
    loading,
    errorText,
    cursorError,
    hasNext,
    hasPrev,
    depth,
    load,
    refresh,
    loadScopeOptions,
    applyFilters,
    goNext,
    goPrev,
    recover,
  }
}
