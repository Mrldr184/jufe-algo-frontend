/**
 * 入队申请状态（W4-11 / 08 §2.12-2/5）：MINE（我的申请）/ REVIEW（待我审批）。
 *
 * - 游标分页，按 created_at 倒序；
 * - MINE：撤回仅 PENDING；已处理未读（viewed_by_applicant=false）时页面自动标记已读清红点；
 * - REVIEW：组长=本队、管理员=全部、教师不可（页面不展示该 Tab，避免无意义 403）；
 * - 审批/撤回成功后本地更新行并广播红点事件，不整页重载。
 */
import { computed, ref } from "vue"
import {
  decideTeamApplication,
  listTeamApplications,
  markTeamApplicationViewed,
  withdrawTeamApplication,
  type TeamApplication,
  type TeamApplicationDecision,
  type TeamApplicationScope,
  type TeamApplicationStatus,
  type TeamApplicationsPage,
} from "./api"
import { teamActionErrorMessage } from "./format"
import { emitTeamBadgeUpdated } from "./badge"
import { problemMessage } from "@/shared/api/problem"
import {
  cursorFromLink,
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"

export const useTeamApplications = () => {
  const scope = ref<TeamApplicationScope>("MINE")
  const status = ref<TeamApplicationStatus | "">("")
  const rows = ref<TeamApplication[]>([])
  const page = ref<TeamApplicationsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<boolean> => {
    loading.value = true
    errorText.value = ""
    forbidden.value = false
    const result = await listTeamApplications({
      limit: 20,
      scope: scope.value,
      ...(status.value ? { status: status.value } : {}),
      ...(cursor ? { cursor } : {}),
    })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return false
    }
    rows.value = (result.data?.items ?? []) as TeamApplication[]
    page.value = result.data
    return true
  }

  const refresh = async (): Promise<boolean> => load(cursorFromLink(trail.value.current))

  const setScope = async (next: TeamApplicationScope): Promise<boolean> => {
    scope.value = next
    status.value = ""
    trail.value = trailReset()
    return load()
  }

  const setStatus = async (next: TeamApplicationStatus | ""): Promise<boolean> => {
    status.value = next
    trail.value = trailReset()
    return load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    const previous = trailBack(trail.value)
    trail.value = previous
    await load(cursorFromLink(previous.current))
  }

  /** 撤回我的 PENDING 申请：成功后就地把行改成 CANCELLED */
  const withdraw = async (application: TeamApplication): Promise<{ error: string }> => {
    const result = await withdrawTeamApplication(application.id)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "withdraw") }
    }
    const index = rows.value.findIndex((item) => item.id === application.id)
    const current = rows.value[index]
    if (index >= 0 && current) {
      const next = [...rows.value]
      next[index] = { ...current, status: "CANCELLED" }
      rows.value = next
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
    rows.value = rows.value.filter((item) => item.id !== application.id)
    emitTeamBadgeUpdated()
    return { error: "" }
  }

  /** 标记单条已处理申请为已读 */
  const markViewed = async (application: TeamApplication): Promise<void> => {
    const result = await markTeamApplicationViewed(application.id)
    if (result.problem || !result.data) return
    const index = rows.value.findIndex((item) => item.id === application.id)
    if (index >= 0) {
      const next = [...rows.value]
      next[index] = result.data
      rows.value = next
    }
    emitTeamBadgeUpdated()
  }

  /**
   * 进入「我的申请」后批量标记已处理未读 → 清红点（R-W4-11）。
   * 失败静默（红点是增强信息，不打扰用户）。
   */
  const markProcessedViewed = async (): Promise<void> => {
    const unread = rows.value.filter(
      (application) =>
        application.status !== "PENDING" && application.viewed_by_applicant === false,
    )
    if (!unread.length) return
    const results = await Promise.all(
      unread.map((application) => markTeamApplicationViewed(application.id)),
    )
    let updated = false
    const next = [...rows.value]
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
      rows.value = next
      emitTeamBadgeUpdated()
    }
  }

  return {
    scope,
    status,
    rows,
    page,
    loading,
    errorText,
    forbidden,
    hasNext,
    hasPrev,
    depth,
    load,
    refresh,
    setScope,
    setStatus,
    goNext,
    goPrev,
    withdraw,
    decide,
    markViewed,
    markProcessedViewed,
  }
}
