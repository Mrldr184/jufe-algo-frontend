/**
 * 侧栏「任务」红点（《任务》 / R-W4-11）。
 *
 * 口径：别人布置给我且未完成的 ACTIVE 任务数（自建/ARCHIVED 不计），唯一来源
 * GET /api/task-badge-counts。跨组件刷新用 CustomEvent（模仿 shared/utils/admin.ts）：
 * 进入任务页、人工确认/撤销、归档、创建任务后广播 TASK_BADGE_EVENT。
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { getTaskBadgeCounts } from "./api"

export const TASK_BADGE_EVENT = "jufe:task-badge-updated"

/** 广播任务红点需刷新（浏览器环境下安全调用，SSR/单测环境 no-op） */
export const emitTaskBadgeUpdated = (): void => {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(TASK_BADGE_EVENT))
}

/** 监听任务红点刷新；返回取消监听函数 */
export const onTaskBadgeUpdated = (handler: () => void): (() => void) => {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(TASK_BADGE_EVENT, handler)
  return () => window.removeEventListener(TASK_BADGE_EVENT, handler)
}

/**
 * 红点状态：登录后加载；登录态变化、事件广播都重算。
 * 拉取失败保持上一次数字（红点不是关键路径，不弹 Toast、不打扰页面）。
 */
export const useTaskBadge = () => {
  const auth = useAuthStore()
  const count = ref(0)
  const loading = ref(false)
  let off: (() => void) | null = null

  const refresh = async (): Promise<void> => {
    if (!auth.isLogin) {
      count.value = 0
      return
    }
    loading.value = true
    const result = await getTaskBadgeCounts()
    loading.value = false
    if (result.data) count.value = Math.max(0, Math.floor(result.data.unfinished_count))
  }

  onMounted(() => {
    off = onTaskBadgeUpdated(() => {
      void refresh()
    })
  })

  watch(
    () => [auth.isLogin, auth.user?.id] as const,
    ([loggedIn]) => {
      if (loggedIn) void refresh()
      else count.value = 0
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    off?.()
    off = null
  })

  return { count, loading, refresh }
}
