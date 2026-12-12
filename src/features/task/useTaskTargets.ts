/**
 * 任务表单的「布置对象」候选（P19）。
 *
 * 权限（08 §0.1）：
 * - 个人：所有角色都能给自己布置（task.create_personal）；
 * - 班级：staff（助教限本人选课班；教师/管理员不限）—— 候选来自 GET /api/classes；
 *   助教先用 GET /api/users/{id} 的 elective_class 收窄（与后端 TASK scope 同一个 ORG Reader），
 *   读不到/没有选课班时 fail-closed：班级候选为空 + 提示，绝不回退成全量；
 * - 团队：组长（admin 也可）—— 契约无「我的团队」查询，按 GET /api/teams 的 my_role 过滤；
 * - 学生/教师不显示班级/团队候选（后端仍会 403 兜底）。
 */
import { computed, ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import { findMyTeams, getUserDetail, listTaskClasses } from "./api"
import type { TaskClass, TaskTarget, TaskTeam } from "./api"

export const useTaskTargets = () => {
  const auth = useAuthStore()
  const classes = ref<TaskClass[]>([])
  const teams = ref<TaskTeam[]>([])
  const loadingClasses = ref(false)
  const loadingTeams = ref(false)
  const classesError = ref("")
  const teamsError = ref("")
  /** 班级候选的口径说明（助教场景）；非助教恒为空 */
  const classHint = ref("")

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

  /**
   * 助教只能布置本人选课班（后端口径：authorizeClassTarget 只放行
   * memberships.elective_class_id 且 type=ELECTIVE 的班）。这里按同一来源收窄；
   * 任何一步读不到就返回空列表 + 提示，fail-closed，不把全部班放出来。
   */
  const filterAssistantClasses = async (all: TaskClass[]): Promise<TaskClass[]> => {
    const userId = auth.user?.id
    if (!userId) {
      classHint.value = "登录后才能给班级布置任务。"
      return []
    }
    const detail = await getUserDetail(userId)
    if (detail.problem) {
      classHint.value = "无法读取你的选课班：" + problemMessage(detail.problem)
      return []
    }
    const elective = detail.data?.elective_class ?? null
    if (!elective) {
      classHint.value = "你还没有选课班，暂时不能给班级布置任务；请联系管理员把你加入选课班。"
      return []
    }
    const mine = all.find((klass) => klass.id === elective.id && klass.type === "ELECTIVE") ?? null
    if (!mine) {
      classHint.value = "你的选课班当前不可布置（可能已归档），请联系管理员。"
      return []
    }
    classHint.value = "你只能给自己带的选课班布置任务。"
    return [mine]
  }

  const loadClasses = async (): Promise<void> => {
    if (!canCreateClass.value) {
      classes.value = []
      classHint.value = ""
      return
    }
    loadingClasses.value = true
    classesError.value = ""
    classHint.value = ""
    const result = await listTaskClasses()
    if (result.problem) {
      loadingClasses.value = false
      classes.value = []
      classesError.value = problemMessage(result.problem)
      return
    }
    const all = result.data ?? []
    const visible = auth.isAssistant ? await filterAssistantClasses(all) : all
    loadingClasses.value = false
    classes.value = visible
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
    classHint,
    selfTarget,
    canCreateClass,
    canCreateTeam,
    teamHint,
    loadClasses,
    loadTeams,
    load,
  }
}
