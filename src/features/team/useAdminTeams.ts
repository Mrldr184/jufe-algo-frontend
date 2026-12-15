/**
 * 后台团队治理状态（W4-11 / 《权限与可见性》 admin.roster/classes/users/teams）。
 *
 * 管理员读全部团队（按状态过滤：在用 / 已解散），可强制解散、查看成员并踢人；
 * 教师不可进后台（父路由 meta.requiresRole=admin + 本页兜底 NoPermission，后端仍二次校验）。
 */
import { ref } from "vue"
import { disbandTeam, listTeams, type TeamStatus } from "./api"
import { teamActionErrorMessage } from "./format"
import { useCursorList } from "@/shared/composables/useCursorList"

export const useAdminTeams = () => {
  const status = ref<TeamStatus>("ACTIVE")
  const keyword = ref("")
  const appliedKeyword = ref("")

  const list = useCursorList({
    fetchPage: (cursor) =>
      listTeams({
        limit: 20,
        status: status.value,
        ...(appliedKeyword.value ? { keyword: appliedKeyword.value } : {}),
        ...(cursor ? { cursor } : {}),
      }),
  })

  /** 刷新：回到第一页（列表口径可能已变） */
  const refresh = async (): Promise<void> => {
    list.resetTrail()
    await list.load()
  }

  const search = async (): Promise<void> => {
    appliedKeyword.value = keyword.value.trim()
    await list.reload()
  }

  const setStatus = async (next: TeamStatus): Promise<void> => {
    status.value = next
    await list.reload()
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
    ...list,
    refresh,
    search,
    setStatus,
    disband,
  }
}
