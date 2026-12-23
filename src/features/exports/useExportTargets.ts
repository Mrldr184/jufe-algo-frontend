import { computed, ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { classTypeText } from "@/shared/utils/adminLabels"
import { problemMessage } from "@/shared/api/problem"
import {
  listExportClasses,
  listExportTasks,
  listExportTeams,
  type ExportClass,
  type ExportTargetType,
  type ExportTask,
  type ExportTeam,
} from "./api"

export interface TargetOption {
  value: ExportTargetType
  label: string
  enabled: boolean
  hint: string
}

export interface NamedOption {
  id: string
  label: string
}

/** 导出目标选项、权限与班级/团队/任务下拉数据。 */
export function useExportTargets(defaults: {
  defaultTargetId?: string
  defaultTargetName?: string
}) {
  const auth = useAuthStore()
  const canSelf = computed(() => auth.isStudent || auth.isAssistant || auth.isAdmin)
  const canGroup = computed(() => auth.isStaff)

  const targetOptions = computed<TargetOption[]>(() => [
    {
      value: "USER",
      label: "我的记录",
      enabled: canSelf.value,
      hint: auth.isTeacher ? "教师无 OJ 做题数据" : "仅能导出本人记录",
    },
    {
      value: "CLASS",
      label: "班级",
      enabled: canGroup.value,
      hint: "仅助教 / 管理员 / 教师可导出班级",
    },
    {
      value: "TEAM",
      label: "团队",
      enabled: canGroup.value,
      hint: "仅助教 / 管理员 / 教师可导出团队",
    },
    {
      value: "TASK",
      label: "作业/任务",
      enabled: canGroup.value,
      hint: "仅助教 / 管理员 / 教师可导出任务",
    },
  ])
  const disabledTargets = computed(() => targetOptions.value.filter((option) => !option.enabled))

  const classes = ref<ExportClass[]>([])
  const classesLoading = ref(false)
  const classesError = ref("")
  const teams = ref<ExportTeam[]>([])
  const teamsLoading = ref(false)
  const teamsError = ref("")
  const tasks = ref<ExportTask[]>([])
  const tasksLoading = ref(false)
  const tasksError = ref("")

  const classOptions = computed<NamedOption[]>(() => {
    const list: NamedOption[] = classes.value.map((item) => ({
      id: item.id,
      label: item.name + "（" + classTypeText(item.type) + "）",
    }))
    const fallbackId = defaults.defaultTargetId ?? ""
    if (fallbackId && !list.some((option) => option.id === fallbackId)) {
      list.unshift({
        id: fallbackId,
        label: (defaults.defaultTargetName || "当前班级") + "（当前班级）",
      })
    }
    return list
  })
  const teamOptions = computed<NamedOption[]>(() =>
    teams.value.map((item) => ({ id: item.id, label: item.name })),
  )
  const taskOptions = computed<NamedOption[]>(() =>
    tasks.value.map((item) => ({
      id: item.id,
      label: item.title + "（" + (item.status === "ARCHIVED" ? "已归档" : "进行中") + "）",
    })),
  )

  const loadClasses = async (): Promise<void> => {
    if (classesLoading.value) return
    classesLoading.value = true
    classesError.value = ""
    const result = await listExportClasses()
    classesLoading.value = false
    // 多页加载中途失败时 API 仍返回已取到的前几页；保留这些选项并显示错误，绝不展示成完整成功。
    classes.value = result.data ?? []
    if (result.problem) {
      classesError.value = problemMessage(result.problem)
      return
    }
    classesError.value = ""
  }

  const loadTeams = async (): Promise<void> => {
    if (teamsLoading.value) return
    teamsLoading.value = true
    teamsError.value = ""
    const result = await listExportTeams(50)
    teamsLoading.value = false
    if (result.problem) {
      teams.value = []
      teamsError.value = problemMessage(result.problem)
      return
    }
    teams.value = result.data ?? []
  }

  const loadTasks = async (): Promise<void> => {
    if (tasksLoading.value) return
    tasksLoading.value = true
    tasksError.value = ""
    const result = await listExportTasks(50)
    tasksLoading.value = false
    if (result.problem) {
      tasks.value = []
      tasksError.value = problemMessage(result.problem)
      return
    }
    tasks.value = result.data ?? []
  }

  return {
    auth,
    canSelf,
    canGroup,
    targetOptions,
    disabledTargets,
    classesLoading,
    classesError,
    teamsLoading,
    teamsError,
    tasksLoading,
    tasksError,
    classOptions,
    teamOptions,
    taskOptions,
    loadClasses,
    loadTeams,
    loadTasks,
  }
}
