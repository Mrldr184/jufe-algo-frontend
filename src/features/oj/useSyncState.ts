/**
 * 同步状态轮询（W3e-02）。
 *
 * 数据源：GET /api/oj-accounts/{id}/sync-state（OJI），**不是 OJD 统计**。
 *
 * 三条硬要求：
 * 1) 能停：状态离开 QUEUED/RUNNING 自动停；关闭面板时 stop()；超过 maxAttempts 兜底停。
 * 2) 页面隐藏暂停、回到前台继续（不后台狂刷）。
 * 3) 失败给人话：用 problemMessage（后端 detail 优先），不吞错误。
 */
import { onBeforeUnmount, ref } from "vue"
import { getOjAccountSyncState, type SyncState } from "./api"
import { isSyncing } from "./statusText"
import { problemMessage } from "@/shared/api/problem"

export interface SyncPollingOptions {
  /** 轮询间隔（毫秒），默认 2s */
  intervalMs?: number
  /** 最多轮询次数（防后端异常时无限轮询），默认 60 次 ≈ 2 分钟 */
  maxAttempts?: number
}

export const useSyncState = (options: SyncPollingOptions = {}) => {
  const intervalMs = options.intervalMs ?? 2000
  const maxAttempts = options.maxAttempts ?? 60

  const accountId = ref<string | null>(null)
  const state = ref<SyncState | null>(null)
  const loading = ref(false)
  const polling = ref(false)
  const attempts = ref(0)
  const errorText = ref("")
  /** 隐藏期间是否被挂起（只影响轮询节奏，不在界面解释） */
  const pausedByHidden = ref(false)

  let timer: ReturnType<typeof setTimeout> | null = null
  let visibilityBound = false

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const stop = (): void => {
    clearTimer()
    polling.value = false
    pausedByHidden.value = false
  }

  const isHidden = (): boolean =>
    typeof document !== "undefined" && document.visibilityState === "hidden"

  const schedule = (): void => {
    clearTimer()
    if (!polling.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    timer = setTimeout(() => {
      void tick()
    }, intervalMs)
  }

  const tick = async (): Promise<void> => {
    if (!polling.value || !accountId.value) return
    if (attempts.value >= maxAttempts) {
      stop()
      errorText.value = "同步耗时较长，可稍后点「立即刷新」查看结果。"
      return
    }
    attempts.value += 1
    loading.value = true
    const result = await getOjAccountSyncState(accountId.value)
    loading.value = false
    if (result.problem) {
      stop()
      errorText.value = problemMessage(result.problem)
      return
    }
    state.value = result.data
    if (!isSyncing(state.value?.status)) {
      stop()
      return
    }
    schedule()
  }

  const onVisibilityChange = (): void => {
    if (typeof document === "undefined" || !polling.value) return
    if (document.visibilityState === "hidden") {
      clearTimer()
      pausedByHidden.value = true
      return
    }
    pausedByHidden.value = false
    schedule()
  }

  const bindVisibility = (): void => {
    if (visibilityBound || typeof document === "undefined") return
    document.addEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = true
  }

  /** 开始轮询某个账号；会先立即拉一次状态 */
  const start = async (id: string): Promise<void> => {
    stop()
    accountId.value = id
    attempts.value = 0
    errorText.value = ""
    state.value = null
    polling.value = true
    bindVisibility()
    await tick()
  }

  /** 手动刷新一次（不启动轮询） */
  const refresh = async (): Promise<void> => {
    if (!accountId.value) return
    loading.value = true
    const result = await getOjAccountSyncState(accountId.value)
    loading.value = false
    if (result.problem) {
      errorText.value = problemMessage(result.problem)
      return
    }
    errorText.value = ""
    state.value = result.data
  }

  onBeforeUnmount(() => {
    stop()
    if (visibilityBound && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange)
      visibilityBound = false
    }
  })

  return {
    accountId,
    state,
    loading,
    polling,
    attempts,
    errorText,
    pausedByHidden,
    start,
    stop,
    refresh,
  }
}
