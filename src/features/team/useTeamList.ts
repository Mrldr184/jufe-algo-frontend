/**
 * 团队列表状态（W4-11 / 《团队》）：keyword 搜索 + 游标分页 + 我的申请状态 + 五态。
 *
 * - 列表接口只给 my_role，不含「我是否已申请」；这里额外拉一次 MINE 申请（limit 100）
 *   得到 team_id → PENDING 申请的映射，用于显示「撤回申请」；
 * - 「我的团队」是用户级事实：分页只持有当前页，my_role 行可能不在本页，所以刷新时单独
 *   扫描一次（契约没有 mine 读口），翻页/搜索沿用；置顶在每页合成并按 id 去重。
 */
import { computed, ref } from "vue"
import {
  createTeam,
  createTeamApplication,
  findMyTeam,
  listTeamApplications,
  listTeams,
  markTeamApplicationViewed,
  withdrawTeamApplication,
  type Team,
  type TeamApplication,
  type TeamCreateRequest,
} from "./api"
import { hasUnreadApplicationResult, teamActionErrorMessage } from "./format"
import { emitTeamBadgeUpdated } from "./badge"
import { useCursorList } from "@/shared/composables/useCursorList"

export const useTeamList = () => {
  const keyword = ref("")
  const appliedKeyword = ref("")
  const pendingByTeam = ref<Record<string, TeamApplication>>({})
  /** 已处理未读的申请：红点口径，页面据此给「知道了」让申请人自己清掉 */
  const unreadResults = ref<TeamApplication[]>([])
  const applicationsLoading = ref(false)

  const list = useCursorList({
    fetchPage: (cursor) =>
      listTeams({
        limit: 20,
        ...(appliedKeyword.value ? { keyword: appliedKeyword.value } : {}),
        ...(cursor ? { cursor } : {}),
      }),
    errorTextOf: (problem) => teamActionErrorMessage(problem, "update"),
    forbiddenOf: (problem) => problem.status === 403,
  })

  /** 我的团队（用户级全局状态，由刷新时的扫描得到，不随翻页/搜索重算） */
  const myTeam = ref<Team | null>(null)
  let myTeamRequestSeq = 0

  /** 拉全局成员身份：失败保留上一次值，不阻塞列表 */
  const loadMyTeam = async (): Promise<void> => {
    const seq = ++myTeamRequestSeq
    const result = await findMyTeam()
    if (seq !== myTeamRequestSeq) return
    if (result.problem) return
    myTeam.value = result.data
  }

  /** 搜索没命中我的队时，不把扫描行插进过滤结果；成员派生状态仍取全局 */
  const pinMyTeam = computed(() => {
    const team = myTeam.value
    if (!team) return false
    const keyword = appliedKeyword.value.toLowerCase()
    return !keyword || team.name.toLowerCase().includes(keyword)
  })

  /** 我的团队置顶在当前页第一行；页内已有同 id 行时用页内数据，且只出现一次 */
  const sortedRows = computed(() => {
    const team = myTeam.value
    if (!team || !pinMyTeam.value) return list.rows.value
    const rows = list.rows.value
    const fromPage = rows.find((row) => row.id === team.id)
    return [fromPage ?? team, ...rows.filter((row) => row.id !== team.id)]
  })

  /** 拉 MINE 申请：PENDING 用于「撤回申请」，已处理未读用于清红点提示；失败不阻塞列表 */
  const loadMyApplications = async (): Promise<void> => {
    applicationsLoading.value = true
    const result = await listTeamApplications({ scope: "MINE", limit: 100 })
    applicationsLoading.value = false
    if (result.problem) return
    const pending: Record<string, TeamApplication> = {}
    const results: TeamApplication[] = []
    for (const application of result.data?.items ?? []) {
      if (application.status === "PENDING") pending[application.team_id] = application
      else if (hasUnreadApplicationResult(application)) results.push(application)
    }
    pendingByTeam.value = pending
    unreadResults.value = results
  }

  /** 刷新：回到第一页并重取成员身份与申请状态（筛选/申请数/成员关系可能已变） */
  const refresh = async (): Promise<void> => {
    list.resetTrail()
    await Promise.all([list.load(), loadMyTeam(), loadMyApplications()])
  }

  const search = async (): Promise<void> => {
    appliedKeyword.value = keyword.value.trim()
    await list.reload()
  }

  const clearSearch = async (): Promise<void> => {
    keyword.value = ""
    appliedKeyword.value = ""
    await list.reload()
  }

  const pendingApplicationOf = (teamId: string): TeamApplication | null =>
    pendingByTeam.value[teamId] ?? null

  /** 建队：成功返回新团队（页面跳详情），失败返回中文提示 */
  const create = async (body: TeamCreateRequest): Promise<{ team: Team | null; error: string }> => {
    const result = await createTeam(body)
    if (result.problem) {
      return { team: null, error: teamActionErrorMessage(result.problem, "create") }
    }
    return { team: result.data, error: "" }
  }

  /** 申请入队：成功后把该队记为 PENDING，按钮立即变「撤回申请」 */
  const apply = async (
    teamId: string,
    reason: string,
  ): Promise<{ application: TeamApplication | null; error: string }> => {
    const result = await createTeamApplication({
      team_id: teamId,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    })
    if (result.problem) {
      return { application: null, error: teamActionErrorMessage(result.problem, "apply") }
    }
    if (result.data) pendingByTeam.value = { ...pendingByTeam.value, [teamId]: result.data }
    emitTeamBadgeUpdated()
    return { application: result.data, error: "" }
  }

  /** 撤回申请：只能撤自己的 PENDING；成功后移除映射 */
  const withdraw = async (teamId: string): Promise<{ error: string }> => {
    const application = pendingByTeam.value[teamId]
    if (!application) return { error: "没有可撤回的申请" }
    const result = await withdrawTeamApplication(application.id)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "withdraw") }
    }
    const next = { ...pendingByTeam.value }
    delete next[teamId]
    pendingByTeam.value = next
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /**
   * 申请人清红点：把「已处理未读」的申请逐条标记已读（接口幂等、仅本人可标），
   * 只要有一条标成功就广播红点变化，壳层据此重拉计数。标失败的那条留在提示里。
   */
  const acknowledgeResults = async (): Promise<void> => {
    const targets = unreadResults.value
    if (!targets.length) return
    const results = await Promise.all(
      targets.map((application) => markTeamApplicationViewed(application.id)),
    )
    const remaining = targets.filter((_, index) => results[index]?.problem)
    unreadResults.value = remaining
    if (remaining.length < targets.length) emitTeamBadgeUpdated()
  }

  return {
    keyword,
    appliedKeyword,
    sortedRows,
    applicationsLoading,
    pendingByTeam,
    unreadResults,
    myTeam,
    ...list,
    refresh,
    search,
    clearSearch,
    loadMyApplications,
    loadMyTeam,
    pendingApplicationOf,
    create,
    apply,
    withdraw,
    acknowledgeResults,
  }
}
