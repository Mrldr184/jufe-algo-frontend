/**
 * 任务表单的「布置对象」候选。
 *
 * 权限（《权限与可见性》）：
 * - 个人：所有角色都能给自己布置（task.create_personal）；
 * - 班级：staff 可选任意班级（助教与管理员同权），候选来自 GET /api/classes；
 * - 团队：组长（admin/助教也可）—— 契约无「我的团队」查询，按 GET /api/teams 的 my_role 过滤；
 * - 学生不显示班级/团队候选（后端仍会 403 兜底）。
 */
import { computed } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { useRequest } from "@/shared/composables/useRequest"
import { findMyTeams, listTaskClasses } from "./api"
import type { TaskClass, TaskTarget, TaskTeam } from "./api"

export const useTaskTargets = () => {
  const auth = useAuthStore()

  const classesReq = useRequest<TaskClass[]>()
  const {
    data: classesData,
    loading: loadingClasses,
    errorText: classesError,
    run: runClasses,
    reset: resetClasses,
  } = classesReq
  const classes = computed(() => classesData.value ?? [])

  const teamsReq = useRequest<TaskTeam[]>()
  const { data: teamsData, loading: loadingTeams, errorText: teamsError, run: runTeams } = teamsReq
  const teams = computed(() =>
    (teamsData.value ?? []).filter((team) => auth.isAdmin || team.my_role === "LEADER"),
  )

  const selfTarget = computed<TaskTarget | null>(() => {
    const user = auth.user
    if (!user) return null
    return { type: "USER", target_id: user.id, name: user.name || user.username }
  })

  const canCreateClass = computed(() => auth.isStaff)
  const canCreateTeam = computed(() => auth.isAdmin || teams.value.length > 0)
  const teamHint = computed(() => {
    if (auth.isAdmin) return "管理员可给任意团队布置（候选为你所在的团队）"
    if (teams.value.length) return ""
    return "只有组长可以布置团队任务。"
  })

  const loadClasses = async (): Promise<void> => {
    if (!canCreateClass.value) {
      resetClasses()
      return
    }
    await runClasses(() => listTaskClasses())
  }

  const loadTeams = async (): Promise<void> => {
    await runTeams(() => findMyTeams())
  }

  const load = async (): Promise<void> => {
    await Promise.all([loadClasses(), loadTeams()])
  }

  return {
    auth,
    classes,
    teams,
    loadingClasses,
    loadingTeams,
    classesError,
    teamsError,
    selfTarget,
    canCreateClass,
    canCreateTeam,
    teamHint,
    loadClasses,
    loadTeams,
    load,
  }
}
