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

  let teamRequestSeq = 0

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
    if (seq !== teamRequestSeq) return false
    loading.value = false
    if (result.problem) {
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
    membersError.value = ""
    const result = await listTeamMembers(id)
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
    statsLoading.value = true
    statsError.value = ""
    const result = await getTeamStatistics(id)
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
    const result = await listTeamApplications({ scope: "MINE", limit: 100 })
    if (result.problem) return
    const items = (result.data?.items ?? []) as TeamApplication[]
    myApplication.value = items.find((application) => application.team_id === id) ?? null
  }

  /** 组长/管理员视角的待审批申请（只保留本队；审批后刷新） */
  const loadReview = async (): Promise<void> => {
    const id = teamId.value
    if (!id) return
    reviewLoading.value = true
    reviewError.value = ""
    const result = await listTeamApplications({ scope: "REVIEW", status: "PENDING", limit: 20 })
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
    if (!teamId.value) {
      loading.value = false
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
    const result = await patchTeam(teamId.value, body)
    if (result.problem) {
      return { team: null, error: teamActionErrorMessage(result.problem, "update") }
    }
    team.value = result.data
    return { team: result.data, error: "" }
  }

  const disband = async (confirmName: string): Promise<{ error: string }> => {
    const result = await disbandTeam(teamId.value, confirmName)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "disband") }
    }
    if (result.data) team.value = result.data
    members.value = []
    reviewApplications.value = []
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
    const result = await removeTeamMember(teamId.value, userId)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "kick") }
    }
    await loadMembers()
    if (team.value) {
      team.value = {
        ...team.value,
        member_count: Math.max(0, (team.value.member_count ?? 1) - 1),
      }
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  const transfer = async (toUserId: string): Promise<{ error: string }> => {
    const result = await transferTeamOwnership(teamId.value, toUserId)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "transfer") }
    }
    if (result.data) team.value = result.data
    await Promise.all([loadMembers(), loadMyApplication()])
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /** 非成员申请加入 */
  const apply = async (
    reason: string,
  ): Promise<{ application: TeamApplication | null; error: string }> => {
    const result = await createTeamApplication({
      team_id: teamId.value,
      ...(reason.trim() ? { reason: reason.trim() } : {}),
    })
    if (result.problem) {
      return { application: null, error: teamActionErrorMessage(result.problem, "apply") }
    }
    myApplication.value = result.data
    emitTeamBadgeUpdated()
    return { application: result.data, error: "" }
  }

  /** 申请人撤回自己的 PENDING 申请 */
  const withdrawApplication = async (): Promise<{ error: string }> => {
    if (!myApplication.value) return { error: "没有可撤回的申请" }
    const result = await withdrawTeamApplication(myApplication.value.id)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "withdraw") }
    }
    myApplication.value = null
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /** 组长/管理员审批 */
  const decide = async (
    applicationId: string,
    decision: TeamApplicationDecision,
    reason: string,
  ): Promise<{ error: string }> => {
    const result = await decideTeamApplication(applicationId, decision, reason)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "decide") }
    }
    await Promise.all([
      loadReview(),
      loadMembers(),
      loadStatistics(),
      (async () => {
        const refreshed = await getTeam(teamId.value)
        if (!refreshed.problem && refreshed.data) team.value = refreshed.data
      })(),
    ])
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
