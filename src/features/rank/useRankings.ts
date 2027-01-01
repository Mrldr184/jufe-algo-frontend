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
  type RankingPeriod,
  type RankingRow,
  type RankingScope,
  type RankingScopeTarget,
} from "./api"
import { RANK_SCOPE_OPTION_TEXT, isInvalidCursorProblem, type RankScopeOption } from "./constants"
import { useCursorList } from "@/shared/composables/useCursorList"

export const useRankings = () => {
  const auth = useAuthStore()
  const scope = ref<RankingScope>("GLOBAL")
  const scopeId = ref<string>("")
  const period = ref<RankingPeriod>("CAREER")

  const myClass = ref<RankingScopeTarget | null>(null)
  const myTeam = ref<RankingScopeTarget | null>(null)
  const scopeOptionsLoading = ref(false)
  /** 游标失效提示（与普通错误分开，便于页面给「重试」按钮） */
  const cursorError = ref(false)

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

  const list = useCursorList({
    fetchPage: (cursor) => fetchRankings({ ...baseQuery(), ...(cursor ? { cursor } : {}) }),
    onPage: () => {
      cursorError.value = false
    },
    // 只有「带着游标翻页」时的 400 才算游标失效；
    // 400 INVALID_ARGUMENT 也可能是 scope/scope_id 组合非法（那是参数错误，不是游标问题）。
    onProblem: (problem, { cursor, reset }) => {
      if (!cursor || !isInvalidCursorProblem(problem)) return undefined
      cursorError.value = true
      reset()
      return "翻页位置已失效（榜单可能已刷新），已回到第一页，请重试。"
    },
  })

  /**
   * 榜单快照的生成时间（契约 required）。抓取与插件同步都有延迟，页面要如实说
   * 「数据生成于 X」，不能暗示这是实时值。
   */
  const generatedAt = computed(() => list.page.value?.generated_at ?? null)

  /**
   * 同一响应、同一快照的本人行。page 在加载中还是旧值，所以 myRank 与旧行一起保留；
   * 失败或 clear 后 page 为 null，myRank 随之归零。旧后端缺字段也按 null。
   */
  const myRank = computed<RankingRow | null>(() => list.page.value?.my_rank ?? null)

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
    await list.reload()
  }

  /** 非法游标后的恢复：回第一页 */
  const recover = async (): Promise<void> => {
    cursorError.value = false
    list.resetTrail()
    await list.load()
  }

  return {
    scope,
    scopeId,
    period,
    myClass,
    myTeam,
    scopeOptions,
    scopeOptionsLoading,
    cursorError,
    generatedAt,
    myRank,
    ...list,
    loadScopeOptions,
    applyFilters,
    recover,
  }
}
