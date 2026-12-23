/**
 * OJ 同步总览的编排（/me/oj 与首页引导共用，唯一数据源 GET /api/oj/sync-overview）。
 *
 * - 首次无数据才进入 loading；已有数据刷新保留旧行并标 refreshing（aria-busy）；
 * - 请求序号丢弃旧响应；动作成功或失败后都静默刷新，避免界面与后端事实脱节；
 * - 仅最近同步为 QUEUED/RUNNING 时轮询，页面隐藏暂停、回到前台继续；每段活跃最多 60 次。
 */
import { computed, getCurrentInstance, onBeforeUnmount, ref } from "vue"
import {
  createOjAccount,
  deleteOjPlatformBinding,
  getOjSyncOverview,
  revokePluginAuthorization,
  updateOjAccount,
  type ApiResult,
  type OjSyncOverview,
  type Platform,
} from "./api"
import { toOjSyncRowView, type OjSyncRowView } from "./syncOverviewView"
import { isSyncing } from "./statusText"
import { problemMessage } from "@/shared/api/problem"

export interface OjSyncPollingOptions {
  /** 轮询间隔（毫秒），默认 2s */
  intervalMs?: number
  /** 每段活跃最多轮询次数，默认 60 次 ≈ 2 分钟 */
  maxAttempts?: number
}

export const POLL_LIMIT_NOTICE = "同步耗时较长，可稍后点「立即刷新」查看结果。"

export const useOjSyncOverview = (options: OjSyncPollingOptions = {}) => {
  const intervalMs = options.intervalMs ?? 2000
  const maxAttempts = options.maxAttempts ?? 60

  const overview = ref<OjSyncOverview | null>(null)
  const loading = ref(true)
  const refreshing = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)
  const noticeText = ref("")
  const polling = ref(false)
  const pausedByHidden = ref(false)
  const attempts = ref(0)

  const rows = computed<OjSyncRowView[]>(() => (overview.value?.items ?? []).map(toOjSyncRowView))
  const boundCount = computed(() => overview.value?.bound_count ?? 0)
  const totalCount = computed(() => overview.value?.total_count ?? 0)
  const hasActive = computed(() =>
    (overview.value?.items ?? []).some((item) => isSyncing(item.sync.status)),
  )

  let requestSeq = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  let visibilityBound = false

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const isHidden = (): boolean =>
    typeof document !== "undefined" && document.visibilityState === "hidden"

  const stopPolling = (): void => {
    clearTimer()
    polling.value = false
    pausedByHidden.value = false
  }

  const limitPolling = (): void => {
    stopPolling()
    noticeText.value = POLL_LIMIT_NOTICE
  }

  const schedule = (): void => {
    clearTimer()
    if (!polling.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    if (attempts.value >= maxAttempts) {
      limitPolling()
      return
    }
    timer = setTimeout(() => {
      void pollTick()
    }, intervalMs)
  }

  const onVisibilityChange = (): void => {
    if (!polling.value) return
    if (isHidden()) {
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

  const unbindVisibility = (): void => {
    if (!visibilityBound || typeof document === "undefined") return
    document.removeEventListener("visibilitychange", onVisibilityChange)
    visibilityBound = false
  }

  const startPolling = (): void => {
    clearTimer()
    noticeText.value = ""
    attempts.value = 0
    polling.value = true
    pausedByHidden.value = false
    bindVisibility()
    schedule()
  }

  const fetchOverview = async (): Promise<"ok" | "error" | "stale"> => {
    const seq = ++requestSeq
    if (overview.value === null) loading.value = true
    else refreshing.value = true
    const result = await getOjSyncOverview()
    if (seq !== requestSeq) return "stale"
    loading.value = false
    refreshing.value = false
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return "error"
    }
    if (!result.data) {
      errorText.value = "同步总览读取失败"
      return "error"
    }
    overview.value = result.data
    forbidden.value = false
    errorText.value = ""
    return "ok"
  }

  const settlePolling = (outcome: "ok" | "error"): void => {
    if (outcome !== "ok") {
      stopPolling()
      return
    }
    if (!hasActive.value) {
      stopPolling()
      noticeText.value = ""
      return
    }
    if (!polling.value) {
      startPolling()
      return
    }
    schedule()
  }

  const pollTick = async (): Promise<void> => {
    timer = null
    if (!polling.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    if (attempts.value >= maxAttempts) {
      limitPolling()
      return
    }
    attempts.value += 1
    const outcome = await fetchOverview()
    if (outcome === "stale") return
    if (outcome !== "ok") {
      stopPolling()
      return
    }
    if (!polling.value) return
    settlePolling(outcome)
  }

  /**
   * 读取总览：silent=true 用于动作后刷新与轮询（不重置活跃段的计数）。
   * 手动刷新会清掉上次超限提示并开启新的活跃段。
   */
  const refresh = async (silent = false): Promise<void> => {
    if (!silent) {
      noticeText.value = ""
      if (!polling.value) {
        stopPolling()
        attempts.value = 0
      }
    }
    const outcome = await fetchOverview()
    if (outcome === "stale") return
    settlePolling(outcome)
  }

  /** 页面卸载/离开时调用：取消防守与在途响应回写。 */
  const stop = (): void => {
    requestSeq += 1
    stopPolling()
  }

  const runAction = async (call: () => Promise<ApiResult<true>>): Promise<string> => {
    const result = await call()
    if (result.problem) {
      await refresh(true)
      return problemMessage(result.problem)
    }
    await refresh(true)
    return ""
  }

  const bindAccount = (platform: Platform, username: string): Promise<string> =>
    runAction(() => createOjAccount({ platform, username }))

  const rebindAccount = (accountId: string, username: string): Promise<string> =>
    runAction(() => updateOjAccount(accountId, { username }))

  const unbindPlatform = (platform: Platform): Promise<string> =>
    runAction(() => deleteOjPlatformBinding(platform))

  const revokeAuthorization = (id: string): Promise<string> =>
    runAction(() => revokePluginAuthorization(id))

  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      stop()
      unbindVisibility()
    })
  }

  return {
    overview,
    rows,
    boundCount,
    totalCount,
    loading,
    refreshing,
    errorText,
    forbidden,
    noticeText,
    polling,
    pausedByHidden,
    attempts,
    hasActive,
    refresh,
    stop,
    bindAccount,
    rebindAccount,
    unbindPlatform,
    revokeAuthorization,
  }
}
