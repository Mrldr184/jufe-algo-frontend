/**
 * 任务详情编排（P18）。
 *
 * 权限/口径（《任务》/5、components/task.yaml）：
 * - 详情：创建者、staff、任务成员可读；其它学生 403；
 * - 统计：创建者/staff；进度：创建者/staff 或任务成员（学生只能读自己参与的任务）；
 * - ARCHIVED：统计/进度只读 task_archives.snapshot（from_snapshot=true），不再实时判定；
 * - 人工确认：仅 staff 且 ACTIVE，只对 MANUAL 题项；撤销后回自动判定。
 */
import { computed, ref, type Ref } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { problemMessage } from "@/shared/api/problem"
import {
  archiveTask,
  checkTaskItem,
  deleteTask,
  getTask,
  getTaskProgress,
  getTaskStatistics,
} from "./api"
import type { Task, TaskProgress, TaskProgressItem, TaskStatistics } from "./api"
import { taskItemLabel } from "./constants"
import { emitTaskBadgeUpdated } from "./badge"

export type TaskItemSource = "auto" | "manual" | "none" | "unknown"

/** 删除任务的结果：alreadyDeleted 表示 404（视为已删，不报失败） */
export interface TaskRemoveResult {
  message: string
  removed: boolean
  alreadyDeleted: boolean
}

export interface TaskItemView {
  item: Task["items"][number]
  label: string
  done: boolean
  /** auto=自动判定；manual=人工确认；none=未完成；unknown=进度不可读/非成员 */
  source: TaskItemSource
}

export const TASK_SOURCE_TEXT: Record<TaskItemSource, string> = {
  auto: "自动判定",
  manual: "人工确认",
  none: "未完成",
  unknown: "未参与",
}

export const useTaskDetail = (taskId: Ref<string>) => {
  const auth = useAuthStore()

  const task = ref<Task | null>(null)
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)
  const notFound = ref(false)

  const statistics = ref<TaskStatistics | null>(null)
  const statsLoading = ref(false)
  const statsError = ref("")

  const progress = ref<TaskProgress | null>(null)
  const progressLoading = ref(false)
  const progressError = ref("")

  const canViewStats = computed(
    () => task.value !== null && (task.value.creator_id === auth.user?.id || auth.isStaff),
  )
  const isMember = computed(
    () => task.value?.my_completed !== null && task.value?.my_completed !== undefined,
  )
  const canViewProgress = computed(() => canViewStats.value || isMember.value)
  const isArchived = computed(() => task.value?.status === "ARCHIVED")
  const canArchive = computed(
    () =>
      task.value?.status === "ACTIVE" && (task.value.creator_id === auth.user?.id || auth.isAdmin),
  )
  const canEdit = computed(() => canArchive.value)
  /** 删除与归档共用 task.update_archive 权限：创建者本人或管理员（ARCHIVED 也可删） */
  const canDelete = computed(
    () => task.value !== null && (task.value.creator_id === auth.user?.id || auth.isAdmin),
  )
  const canManualCheck = computed(() => auth.isStaff && task.value?.status === "ACTIVE")
  const fromSnapshot = computed(
    () => statistics.value?.from_snapshot === true || progress.value?.from_snapshot === true,
  )

  const myMember = computed(() => {
    const userId = auth.user?.id
    if (!userId || !progress.value) return null
    return progress.value.members.find((member) => member.user_id === userId) ?? null
  })

  const itemViews = computed<TaskItemView[]>(() => {
    const current = task.value
    if (!current) return []
    return current.items.map((item) => {
      const member = myMember.value
      const status = member?.items.find((entry) => entry.item_id === item.id)
      const done = status?.done === true
      let source: TaskItemSource = "unknown"
      if (progress.value && member) {
        if (item.type === "MANUAL") {
          if (status?.checked === true) source = "manual"
          else source = done ? "auto" : "none"
        } else {
          source = done ? "auto" : "none"
        }
      }
      return { item, label: taskItemLabel(item), done, source }
    })
  })

  // 每次取数都带序号：参数切换后旧响应（含统计/进度）一律丢弃
  let loadSeq = 0
  let statsSeq = 0
  let progressSeq = 0

  const loadStatistics = async (): Promise<void> => {
    const id = taskId.value
    if (!canViewStats.value || !id) return
    const seq = ++statsSeq
    statsLoading.value = true
    statsError.value = ""
    const result = await getTaskStatistics(id)
    if (seq !== statsSeq || id !== taskId.value) return
    statsLoading.value = false
    if (result.problem) {
      statistics.value = null
      statsError.value = problemMessage(result.problem)
      return
    }
    statistics.value = result.data
  }

  const loadProgress = async (): Promise<void> => {
    const id = taskId.value
    if (!canViewProgress.value || !id) return
    const seq = ++progressSeq
    progressLoading.value = true
    progressError.value = ""
    const result = await getTaskProgress(id)
    if (seq !== progressSeq || id !== taskId.value) return
    progressLoading.value = false
    if (result.problem) {
      progress.value = null
      progressError.value = problemMessage(result.problem)
      return
    }
    progress.value = result.data
  }

  const loadAggregates = async (): Promise<void> => {
    await Promise.all([loadStatistics(), loadProgress()])
  }

  const load = async (): Promise<void> => {
    const id = taskId.value
    const seq = ++loadSeq
    // 切换/重试立即清空上一实体并把在途聚合请求作废，避免旧数据被当作当前任务展示
    statsSeq += 1
    progressSeq += 1
    task.value = null
    statistics.value = null
    progress.value = null
    errorText.value = ""
    statsError.value = ""
    progressError.value = ""
    forbidden.value = false
    notFound.value = false
    loading.value = false
    statsLoading.value = false
    progressLoading.value = false
    if (!id) return
    loading.value = true
    const result = await getTask(id)
    if (seq !== loadSeq || id !== taskId.value) return
    loading.value = false
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      else if (result.problem.status === 404) notFound.value = true
      else errorText.value = problemMessage(result.problem)
      return
    }
    task.value = result.data
    await loadAggregates()
  }

  const refresh = async (): Promise<void> => {
    await load()
  }

  /** 归档：成功返回空串；失败返回人话（409 = 已归档/状态冲突） */
  const archive = async (): Promise<string> => {
    const id = taskId.value
    if (!id) return "任务不存在"
    const result = await archiveTask(id)
    if (result.problem) return problemMessage(result.problem)
    if (id === taskId.value) {
      if (result.data) task.value = result.data
      await loadAggregates()
    }
    emitTaskBadgeUpdated()
    return ""
  }

  /**
   * 删除任务：成功返回 removed=true；404 视为「已在别处删掉」（alreadyDeleted=true，不报失败）；
   * 其它错误返回人话。成功后清空本地任务并广播红点刷新。
   */
  const remove = async (confirmTitle: string): Promise<TaskRemoveResult> => {
    const id = taskId.value
    if (!id) return { message: "任务不存在", removed: false, alreadyDeleted: false }
    const result = await deleteTask(id, confirmTitle)
    if (result.problem) {
      if (result.problem.status === 404) {
        if (id === taskId.value) {
          task.value = null
          notFound.value = true
        }
        emitTaskBadgeUpdated()
        return { message: "", removed: true, alreadyDeleted: true }
      }
      return { message: problemMessage(result.problem), removed: false, alreadyDeleted: false }
    }
    if (id === taskId.value) task.value = null
    emitTaskBadgeUpdated()
    return { message: "", removed: true, alreadyDeleted: false }
  }

  /** 人工确认/撤销：成功返回空串；失败返回人话 */
  const check = async (itemId: string, userId: string, checked: boolean): Promise<string> => {
    const id = taskId.value
    if (!id) return "任务不存在"
    const result = await checkTaskItem(id, {
      item_id: itemId,
      user_id: userId,
      checked,
    })
    if (result.problem) return problemMessage(result.problem)
    if (id === taskId.value) await loadAggregates()
    emitTaskBadgeUpdated()
    return ""
  }

  /** 某个成员在某题的完成明细（矩阵渲染用） */
  const itemStatusOf = (memberId: string, itemId: string): TaskProgressItem | null => {
    const member = progress.value?.members.find((entry) => entry.user_id === memberId)
    return member?.items.find((entry) => entry.item_id === itemId) ?? null
  }

  return {
    auth,
    task,
    loading,
    errorText,
    forbidden,
    notFound,
    statistics,
    statsLoading,
    statsError,
    progress,
    progressLoading,
    progressError,
    canViewStats,
    canViewProgress,
    isMember,
    isArchived,
    canArchive,
    canEdit,
    canDelete,
    canManualCheck,
    fromSnapshot,
    myMember,
    itemViews,
    load,
    refresh,
    loadStatistics,
    loadProgress,
    loadAggregates,
    archive,
    remove,
    check,
    itemStatusOf,
  }
}
