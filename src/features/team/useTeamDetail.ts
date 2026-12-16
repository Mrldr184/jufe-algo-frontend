/**
 * 团队详情状态（W4-11 / 《团队》）：团队投影 + 成员 + OJD 统计 + 我的申请 + 待审批。
 *
 * 五态拆分：团队主体（teamError/forbidden/notFound）与统计卡（statsError）各自重试，
 * 统计失败不拖垮详情；成员/待审批失败只影响各自卡片。
 * 所有写操作返回 { error } 文案（走 teamActionErrorMessage），由页面 toast 并刷新。
 */
import { ref, type Ref } from "vue"
import {
  createTeamApplication,
  decideTeamApplication,
  disbandTeam,
  getTeam,
  getTeamStatistics,
  leaveTeam,
  listTeamApplications,
  listTeamMembers,
  patchTeam,
  removeTeamMember,
  transferTeamOwnership,
  withdrawTeamApplication,
  type Team,
  type TeamApplication,
  type TeamApplicationDecision,
  type TeamMember,
  type TeamPatchRequest,
  type TeamStatistics,
} from "./api"
import { teamActionErrorMessage } from "./format"
import { emitTeamBadgeUpdated } from "./badge"
import { problemMessage } from "@/shared/api/problem"

export const useTeamDetail = (teamId: Ref<string>) => {
  const team = ref<Team | null>(null)
  const members = ref<TeamMember[]>([])
  const statistics = ref<TeamStatistics | null>(null)
  const myApplication = ref<TeamApplication | null>(null)
  const reviewApplications = ref<TeamApplication[]>([])

  const loading = ref(false)
  const statsLoading = ref(false)
  const reviewLoading = ref(false)
  const teamError = ref("")
  const membersError = ref("")
  const statsError = ref("")
  const reviewError = ref("")
  const forbidden = ref(false)
  const notFound = ref(false)

  // 各区块独立请求序号：参数切换后旧响应（含成员/统计/申请）一律丢弃
  let teamRequestSeq = 0
  let membersRequestSeq = 0
  let statsRequestSeq = 0
  let myApplicationRequestSeq = 0
  let reviewRequestSeq = 0

  const loadTeam = async (): Promise<boolean> => {
    const id = teamId.value
    if (!id) {
      loading.value = false
      teamError.value = "缺少团队 ID"
      return false
    }
    const seq = ++teamRequestSeq
    loading.value = true
    teamError.value = ""
    forbidden.value = false
    notFound.value = false
    const result = await getTeam(id)
    if (seq !== teamRequestSeq || id !== teamId.value) return false
    loading.value = false
    if (result.problem) {
      team.value = null
      if (result.problem.status === 403) forbidden.value = true
      if (result.problem.status === 404) notFound.value = true
      teamError.value = problemMessage(result.problem)
      return false
    }
    team.value = result.data
    return true
  }

  const loadMembers = async (): Promise<void> => {
    const id = teamId.value
    if (!id) return
    const seq = ++membersRequestSeq
    membersError.value = ""
    const result = await listTeamMembers(id)
    if (seq !== membersRequestSeq || id !== teamId.value) return
    if (result.problem) {
      members.value = []
      membersError.value = problemMessage(result.problem)
      return
    }
    members.value = result.data?.items ?? []
  }

  const loadStatistics = async (): Promise<void> => {
    const id = teamId.value
    if (!id) return
    const seq = ++statsRequestSeq
    statsLoading.value = true
    statsError.value = ""
    const result = await getTeamStatistics(id)
    if (seq !== statsRequestSeq || id !== teamId.value) return
    statsLoading.value = false
    if (result.problem) {
      statistics.value = null
      statsError.value = problemMessage(result.problem)
      return
    }
    statistics.value = result.data
  }

  const loadMyApplication = async (): Promise<void> => {
    const id = teamId.value
    if (!id) return
    const seq = ++myApplicationRequestSeq
    const result = await listTeamApplications({ scope: "MINE", limit: 100 })
    if (seq !== myApplicationRequestSeq || id !== teamId.value) return
    if (result.problem) return
    const items = (result.data?.items ?? []) as TeamApplication[]
    myApplication.value = items.find((application) => application.team_id === id) ?? null
  }

  /** 组长/管理员视角的待审批申请（只保留本队；审批后刷新） */
  const loadReview = async (): Promise<void> => {
    const id = teamId.value
    if (!id) return
    const seq = ++reviewRequestSeq
    reviewLoading.value = true
    reviewError.value = ""
    const result = await listTeamApplications({ scope: "REVIEW", status: "PENDING", limit: 20 })
    if (seq !== reviewRequestSeq || id !== teamId.value) return
    reviewLoading.value = false
    if (result.problem) {
      reviewApplications.value = []
      reviewError.value = problemMessage(result.problem)
      return
    }
    const items = (result.data?.items ?? []) as TeamApplication[]
    reviewApplications.value = items.filter((application) => application.team_id === id)
  }

  const load = async (): Promise<void> => {
    // 切换/重试立即清空上一团队并作废在途请求，旧实体不能继续展示或被误读
    // 待审批也在清空范围内：递增序号作废旧 review 响应，团队/权限就绪后由页面重新取
    reviewRequestSeq += 1
    team.value = null
    members.value = []
    statistics.value = null
    myApplication.value = null
    reviewApplications.value = []
    teamError.value = ""
    membersError.value = ""
    statsError.value = ""
    reviewError.value = ""
    forbidden.value = false
    notFound.value = false
    loading.value = false
    statsLoading.value = false
    reviewLoading.value = false
    if (!teamId.value) {
      teamError.value = "缺少团队 ID"
      return
    }
    void loadStatistics()
    const [loaded] = await Promise.all([loadTeam(), loadMembers(), loadMyApplication()])
    if (!loaded) return
    // 待审批区由页面按权限触发（非组长请求 REVIEW 没有意义）
  }

  const refresh = async (): Promise<void> => {
    await load()
  }

  const updateTeam = async (
    body: TeamPatchRequest,
  ): Promise<{ team: Team | null; error: string }> => {
    const id = teamId.value
    const result = await patchTeam(id, body)
    if (result.problem) {
      return { team: null, error: teamActionErrorMessage(result.problem, "update") }
    }
    if (id !== teamId.value) return { team: null, error: "" }
    team.value = result.data
    return { team: result.data, error: "" }
  }

  const disband = async (confirmName: string): Promise<{ error: string }> => {
    const id = teamId.value
    const result = await disbandTeam(id, confirmName)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "disband") }
    }
    if (id === teamId.value) {
      if (result.data) team.value = result.data
      members.value = []
      reviewApplications.value = []
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  const leave = async (): Promise<{ error: string }> => {
    const result = await leaveTeam(teamId.value)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "leave") }
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  const kick = async (userId: string): Promise<{ error: string }> => {
    const id = teamId.value
    const result = await removeTeamMember(id, userId)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "kick") }
    }
    if (id === teamId.value) {
      await loadMembers()
      if (team.value) {
        team.value = {
          ...team.value,
          member_count: Math.max(0, (team.value.member_count ?? 1) - 1),
        }
      }
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  const transfer = async (toUserId: string): Promise<{ error: string }> => {
    const id = teamId.value
    const result = await transferTeamOwnership(id, toUserId)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "transfer") }
    }
    if (id === teamId.value) {
      if (result.data) team.value = result.data
      await Promise.all([loadMembers(), loadMyApplication()])
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /** 非成员申请加入 */
  const apply = async (
    reason: string,
  ): Promise<{ application: TeamApplication | null; error: string }> => {
    const id = teamId.value
    const result = await createTeamApplication({
      team_id: id,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    })
    if (result.problem) {
      return { application: null, error: teamActionErrorMessage(result.problem, "apply") }
    }
    if (id === teamId.value) myApplication.value = result.data
    emitTeamBadgeUpdated()
    return { application: result.data, error: "" }
  }

  /** 申请人撤回自己的 PENDING 申请 */
  const withdrawApplication = async (): Promise<{ error: string }> => {
    const current = myApplication.value
    if (!current) return { error: "没有可撤回的申请" }
    const id = teamId.value
    const result = await withdrawTeamApplication(current.id)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "withdraw") }
    }
    if (id === teamId.value && myApplication.value?.id === current.id) {
      myApplication.value = null
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /** 组长/管理员审批 */
  const decide = async (
    applicationId: string,
    decision: TeamApplicationDecision,
    reason: string,
  ): Promise<{ error: string }> => {
    const id = teamId.value
    const result = await decideTeamApplication(applicationId, decision, reason)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "decide") }
    }
    if (id === teamId.value) {
      await Promise.all([
        loadReview(),
        loadMembers(),
        loadStatistics(),
        (async () => {
          const refreshed = await getTeam(id)
          if (id === teamId.value && !refreshed.problem && refreshed.data) {
            team.value = refreshed.data
          }
        })(),
      ])
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  return {
    team,
    members,
    statistics,
    myApplication,
    reviewApplications,
    loading,
    statsLoading,
    reviewLoading,
    teamError,
    membersError,
    statsError,
    reviewError,
    forbidden,
    notFound,
    load,
    refresh,
    loadStatistics,
    loadReview,
    updateTeam,
    disband,
    leave,
    kick,
    transfer,
    apply,
    withdrawApplication,
    decide,
  }
}
