/**
 * 后台团队治理状态（W4-11 / 08 §0.1 admin.roster/classes/users/teams）。
 *
 * 管理员读全部团队（按状态过滤：在用 / 已解散），可强制解散、查看成员并踢人；
 * 教师不可进后台（父路由 meta.requiresRole=admin + 本页兜底 NoPermission，后端仍二次校验）。
 */
import { computed, ref } from "vue"
import { disbandTeam, listTeams, type Team, type TeamsPage, type TeamStatus } from "./api"
import { teamActionErrorMessage } from "./format"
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

export const useAdminTeams = () => {
  const status = ref<TeamStatus>("ACTIVE")
  const keyword = ref("")
  const appliedKeyword = ref("")
  const rows = ref<Team[]>([])
  const page = ref<TeamsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    forbidden.value = false
    const result = await listTeams({
      limit: 20,
      status: status.value,
      ...(appliedKeyword.value ? { keyword: appliedKeyword.value } : {}),
      ...(cursor ? { cursor } : {}),
    })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = (result.data?.items ?? []) as Team[]
    page.value = result.data
  }

  const refresh = async (): Promise<void> => {
    trail.value = trailReset()
    await load()
  }

  const search = async (): Promise<void> => {
    appliedKeyword.value = keyword.value.trim()
    trail.value = trailReset()
    await load()
  }

  const setStatus = async (next: TeamStatus): Promise<void> => {
    status.value = next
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
    const previous = trailBack(trail.value)
    trail.value = previous
    await load(cursorFromLink(previous.current))
  }

  /** 强制解散（管理员；同样需要队名二次确认，后端 confirm_name 校验） */
  const disband = async (teamId: string, confirmName: string): Promise<{ error: string }> => {
    const result = await disbandTeam(teamId, confirmName)
    if (result.problem) {
      return { error: teamActionErrorMessage(result.problem, "disband") }
    }
    await refresh()
    return { error: "" }
  }

  return {
    status,
    keyword,
    appliedKeyword,
    rows,
    page,
    loading,
    errorText,
    forbidden,
    hasNext,
    hasPrev,
    depth,
    refresh,
    search,
    setStatus,
    goNext,
    goPrev,
    disband,
  }
}
