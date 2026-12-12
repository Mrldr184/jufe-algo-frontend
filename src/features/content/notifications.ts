/**
 * 内容域未读红点：**供壳（f-shell）侧栏红点使用**，不在页面里自造轮询。
 *
 * 口径（契约 GET /api/content/unread-counts）：messages = receiver=me 且 read_at IS NULL 的私信数。
 * 群发（broadcast）已从产品下线：响应里仍可能带 broadcasts，但前端不展示、也不计入侧栏徽标
 * —— 已经没有页面能消费它，显示出来只会是点不掉的红点。
 *
 * 轮询策略：
 * - 默认 60s 拉一次；组件卸载自动停；
 * - document.hidden（切后台/最小化）时暂停，回到可见立即刷新一次再继续；
 * - 对外提供 refresh()（页面/壳在发送、标已读后可主动校正红点）。
 */
import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref } from "vue"
import { getContentUnreadCounts } from "./api"
import { problemMessage } from "@/shared/api/problem"

export interface UseUnreadCountsOptions {
  /** 轮询间隔（毫秒），默认 60000；小于 1000 按 1000 处理 */
  intervalMs?: number
  /** 组件内使用时是否挂载后自动开始（默认 true；测试可直接 start()） */
  autoStart?: boolean
}

export const useUnreadCounts = (options: UseUnreadCountsOptions = {}) => {
  const intervalMs = Math.max(1000, options.intervalMs ?? 60_000)
  const autoStart = options.autoStart !== false

  /** 未读私信数（社区分组当前唯一的未读来源） */
  const messages = ref(0)
  const loading = ref(false)
  const errorText = ref("")
  const started = ref(false)
  const pausedByHidden = ref(false)

  let timer: ReturnType<typeof setTimeout> | null = null
  let visibilityBound = false

  /** 社区分组徽标：群发下线后只剩私信，「未读合计」就是私信未读 */
  const total = computed(() => messages.value)
  const hasUnread = computed(() => messages.value > 0)

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const isHidden = (): boolean =>
    typeof document !== "undefined" &&
    (document.hidden === true || document.visibilityState === "hidden")

  /** 拉一次未读数（页面在标已读/发消息后也可以直接调） */
  const refresh = async (): Promise<void> => {
    loading.value = true
    const result = await getContentUnreadCounts()
    loading.value = false
    if (result.problem) {
      errorText.value = problemMessage(result.problem)
      return
    }
    errorText.value = ""
    messages.value = Math.max(0, Number(result.data?.messages) || 0)
  }

  const schedule = (): void => {
    clearTimer()
    if (!started.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    timer = setTimeout(() => {
      void tick()
    }, intervalMs)
  }

  const tick = async (): Promise<void> => {
    if (!started.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    await refresh()
    schedule()
  }

  const onVisibilityChange = (): void => {
    if (!started.value) return
    if (isHidden()) {
      clearTimer()
      pausedByHidden.value = true
      return
    }
    pausedByHidden.value = false
    void tick()
  }

  const bindVisibility = (): void => {
    if (visibilityBound || typeof document === "undefined") return
    document.addEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = true
  }

  const unbindVisibility = (): void => {
    if (!visibilityBound || typeof document === "undefined") return
    document.removeEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = false
  }

  /** 开始轮询（立即拉一次） */
  const start = (): void => {
    if (started.value) return
    started.value = true
    bindVisibility()
    void tick()
  }

  const stop = (): void => {
    started.value = false
    pausedByHidden.value = false
    clearTimer()
    unbindVisibility()
  }

  // 直接在组件 setup 里使用时自动启停；纯函数测试（无组件实例）手动 start()
  if (getCurrentInstance()) {
    onMounted(() => {
      if (autoStart) start()
    })
    onBeforeUnmount(stop)
  }

  return {
    messages,
    total,
    hasUnread,
    loading,
    errorText,
    started,
    pausedByHidden,
    refresh,
    start,
    stop,
  }
}
