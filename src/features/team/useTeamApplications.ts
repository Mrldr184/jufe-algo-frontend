/**
 * 入队申请状态（W4-11 / 08 §2.12-2/5）：MINE（我的申请）/ REVIEW（待我审批）。
 *
 * - 游标分页，按 created_at 倒序；
 * - MINE：撤回仅 PENDING；已处理未读（viewed_by_applicant=false）时页面自动标记已读清红点；
 * - REVIEW：组长=本队、管理员=全部、教师不可（页面不展示该 Tab，避免无意义 403）；
 * - 审批/撤回成功后本地更新行并广播红点事件，不整页重载。
 */
import { ref } from "vue"
import {
  decideTeamApplication,
  listTeamApplications,
  markTeamApplicationViewed,
  withdrawTeamApplication,
  type TeamApplication,
  type TeamApplicationDecision,
  type TeamApplicationScope,
  type TeamApplicationStatus,
} from "./api"
import { teamActionErrorMessage } from "./format"
import { emitTeamBadgeUpdated } from "./badge"
import { useCursorList } from "@/shared/composables/useCursorList"

export const useTeamApplications = () => {
  const scope = ref<TeamApplicationScope>("MINE")
  const status = ref<TeamApplicationStatus | "">("")

  const list = useCursorList({
    fetchPage: (cursor) =>
      listTeamApplications({
        limit: 20,
        scope: scope.value,
        ...(status.value ? { status: status.value } : {}),
        ...(cursor ? { cursor } : {}),
      }),
  })

  const setScope = async (next: TeamApplicationScope): Promise<boolean> => {
    scope.value = next
    status.value = ""
    await list.reload()
    return list.problem.value === null
  }

  const setStatus = async (next: TeamApplicationStatus | ""): Promise<boolean> => {
    status.value = next
    await list.reload()
    return list.problem.value === null
  }

  /** 撤回我的 PENDING 申请：成功后就地把行改成 CANCELLED */
  const withdraw = async (application: TeamApplication): Promise<{ error: string }> => {
    const result = await withdrawTeamApplication(application.id)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "withdraw") }
    }
    const index = list.rows.value.findIndex((item) => item.id === application.id)
    const current = list.rows.value[index]
    if (index >= 0 && current) {
      const next = [...list.rows.value]
      next[index] = { ...current, status: "CANCELLED" }
      list.rows.value = next
    }
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /** 审批（组长/管理员）：成功后从「待我审批」列表移除该行 */
  const decide = async (
    application: TeamApplication,
    decision: TeamApplicationDecision,
    reason: string,
  ): Promise<{ error: string }> => {
    const result = await decideTeamApplication(application.id, decision, reason)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "decide") }
    }
    list.rows.value = list.rows.value.filter((item) => item.id !== application.id)
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /** 标记单条已处理申请为已读 */
  const markViewed = async (application: TeamApplication): Promise<void> => {
    const result = await markTeamApplicationViewed(application.id)
    if (result.problem || !result.data) return
    const index = list.rows.value.findIndex((item) => item.id === application.id)
    if (index >= 0) {
      const next = [...list.rows.value]
      next[index] = result.data
      list.rows.value = next
    }
    emitTeamBadgeUpdated()
  }

  /**
   * 进入「我的申请」后批量标记已处理未读 → 清红点（R-W4-11）。
   * 失败静默（红点是增强信息，不打扰用户）。
   */
  const markProcessedViewed = async (): Promise<void> => {
    const unread = list.rows.value.filter(
      (application) =>
        application.status !== "PENDING" && application.viewed_by_applicant === false,
    )
    if (!unread.length) return
    const results = await Promise.all(
      unread.map((application) => markTeamApplicationViewed(application.id)),
    )
    let updated = false
    const next = [...list.rows.value]
    results.forEach((result, index) => {
      const target = unread[index]
      if (!target || result.problem || !result.data) return
      const rowIndex = next.findIndex((item) => item.id === target.id)
      if (rowIndex >= 0) {
        next[rowIndex] = result.data
        updated = true
      }
    })
    if (updated) {
      list.rows.value = next
      emitTeamBadgeUpdated()
    }
  }

  return {
    scope,
    status,
    ...list,
    setScope,
    setStatus,
    withdraw,
    decide,
    markViewed,
    markProcessedViewed,
  }
}
