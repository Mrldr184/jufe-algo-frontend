/**
 * 任务表单的「布置对象」候选（P19）。
 *
 * 权限（《权限与可见性》）：
 * - 个人：所有角色都能给自己布置（task.create_personal）；
 * - 班级：staff 可选任意班级（助教与管理员同权），候选来自 GET /api/classes；
 * - 团队：组长（admin/助教也可）—— 契约无「我的团队」查询，按 GET /api/teams 的 my_role 过滤；
 * - 学生不显示班级/团队候选（后端仍会 403 兜底）。
 */
import { computed, ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import { findMyTeams, listTaskClasses } from "./api"
import type { TaskClass, TaskTarget, TaskTeam } from "./api"

export const useTaskTargets = () => {
  const auth = useAuthStore()
  const classes = ref<TaskClass[]>([])
  const teams = ref<TaskTeam[]>([])
  const loadingClasses = ref(false)
  const loadingTeams = ref(false)
  const classesError = ref("")
  const teamsError = ref("")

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
      classes.value = []
      return
    }
    loadingClasses.value = true
    classesError.value = ""
    const result = await listTaskClasses()
    if (result.problem) {
      loadingClasses.value = false
      classes.value = []
      classesError.value = problemMessage(result.problem)
      return
    }
    loadingClasses.value = false
    classes.value = result.data ?? []
  }

  const loadTeams = async (): Promise<void> => {
    loadingTeams.value = true
    teamsError.value = ""
    const result = await findMyTeams()
    loadingTeams.value = false
    if (result.problem) {
      teams.value = []
      teamsError.value = problemMessage(result.problem)
      return
    }
    const mine = result.data ?? []
    // 非管理员只有组长能布置团队任务；管理员也只看自己所在团队（契约无全量团队用途）
    teams.value = mine.filter((team) => auth.isAdmin || team.my_role === "LEADER")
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
