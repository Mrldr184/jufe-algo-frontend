/**
 * 团队列表状态（W4-11 / 08 §2.12）：keyword 搜索 + 游标分页 + 我的申请状态 + 五态。
 *
 * - 列表接口只给 my_role，不含「我是否已申请」；这里额外拉一次 MINE 申请（limit 100）
 *   得到 team_id → PENDING 申请的映射，用于显示「撤回申请」；
 * - 我的团队从当前页 rows 里找 my_role，命中则置顶 + 页面高亮（后端只按 created_at 倒序，
 *   没有「我的团队」专用读口）。
 */
import { computed, ref } from "vue"
import {
  createTeam,
  createTeamApplication,
  listTeamApplications,
  listTeams,
  markTeamApplicationViewed,
  withdrawTeamApplication,
  type Team,
  type TeamApplication,
  type TeamCreateRequest,
  type TeamsPage,
} from "./api"
import { hasUnreadApplicationResult, teamActionErrorMessage } from "./format"
import { emitTeamBadgeUpdated } from "./badge"
import {
  cursorFromLink,
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"

export const useTeamList = () => {
  const keyword = ref("")
  const appliedKeyword = ref("")
  const rows = ref<Team[]>([])
  const page = ref<TeamsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)
  const pendingByTeam = ref<Record<string, TeamApplication>>({})
  /** 已处理未读的申请：红点口径，页面据此给「知道了」让申请人自己清掉 */
  const unreadResults = ref<TeamApplication[]>([])
  const applicationsLoading = ref(false)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  /** 当前页里我的团队（可能不在本页，见文件头说明） */
  const myTeam = computed<Team | null>(
    () => rows.value.find((team) => team.my_role !== null) ?? null,
  )

  /** 我的团队置顶（其余保持后端顺序；Array.prototype.sort 稳定） */
  const sortedRows = computed(() =>
    [...rows.value].sort((a, b) => Number(b.my_role !== null) - Number(a.my_role !== null)),
  )

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    forbidden.value = false
    const result = await listTeams({
      limit: 20,
      ...(appliedKeyword.value ? { keyword: appliedKeyword.value } : {}),
      ...(cursor ? { cursor } : {}),
    })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = teamActionErrorMessage(result.problem, "update")
      return
    }
    rows.value = (result.data?.items ?? []) as Team[]
    page.value = result.data
  }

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

  const refresh = async (): Promise<void> => {
    trail.value = trailReset()
    await Promise.all([load(), loadMyApplications()])
  }

  const search = async (): Promise<void> => {
    appliedKeyword.value = keyword.value.trim()
    trail.value = trailReset()
    await load()
  }

  const clearSearch = async (): Promise<void> => {
    keyword.value = ""
    appliedKeyword.value = ""
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    const nextLink = page.value?.next
    if (!cursor || !nextLink) return
    trail.value = trailForward(trail.value, nextLink)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    const previous = trailBack(trail.value)
    trail.value = previous
    await load(cursorFromLink(previous.current))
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
    rows,
    sortedRows,
    page,
    loading,
    errorText,
    forbidden,
    applicationsLoading,
    pendingByTeam,
    hasNext,
    hasPrev,
    depth,
    myTeam,
    refresh,
    search,
    clearSearch,
    goNext,
    goPrev,
    loadMyApplications,
    pendingApplicationOf,
    unreadResults,
    create,
    apply,
    withdraw,
    acknowledgeResults,
  }
}
