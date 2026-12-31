/**
 * 我的导出任务编排。
 *
 * - 列表：keyset 游标 + 「加载更多」追加（契约不返回 total）
 * - 轮询：只轮询 QUEUED/RUNNING（以及下载返回 409 后强制补轮询的作业），默认 3s；
 *   页面隐藏暂停、重新可见恢复；持续超过 2 分钟停止并给提示
 * - 下载：状态不是 SUCCEEDED 不发请求；409=尚未完成（继续轮询）、410=已过期、404=行级错误
 */
import { computed, onBeforeUnmount, ref } from "vue"
import { problemMessage, type Problem } from "@/shared/api/problem"
import { nextCursorOf } from "@/shared/utils/cursor"
import {
  downloadExportJobFile,
  getExportJob,
  listExportJobs,
  type ExportJob,
  type ExportJobsPage,
} from "./api"
import { isActiveExportJob, isJobExpired } from "./format"

export interface ExportNotice {
  tone: "warn" | "bad"
  text: string
}

export interface UseExportJobsOptions {
  /** 轮询间隔（毫秒，默认 3000；测试可注入更短值） */
  intervalMs?: number
  /** 最长自动轮询时长（毫秒，默认 120000 = 2 分钟） */
  maxPollMs?: number
  /** 当前时间（毫秒；测试可注入） */
  now?: () => number
}

const DEFAULT_INTERVAL_MS = 3000
const DEFAULT_MAX_POLL_MS = 2 * 60 * 1000

export const useExportJobs = (options: UseExportJobsOptions = {}) => {
  const intervalMs = Math.max(100, Math.floor(options.intervalMs ?? DEFAULT_INTERVAL_MS))
  const maxPollMs = Math.max(intervalMs, Math.floor(options.maxPollMs ?? DEFAULT_MAX_POLL_MS))
  const now = options.now ?? (() => Date.now())

  const rows = ref<ExportJob[]>([])
  const page = ref<ExportJobsPage | null>(null)
  const loading = ref(false)
  const loadingMore = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)

  /** 行级提示：409 尚未完成 / 410 已过期 / 404 不存在等 */
  const notices = ref<Record<string, ExportNotice>>({})
  /** 已被 410 判定的作业 */
  const expiredIds = ref<Record<string, true>>({})
  /** 已被 404 判定的作业（行内错误，停止轮询） */
  const blockedIds = ref<Record<string, true>>({})

  const polling = ref(false)
  const pausedByHidden = ref(false)
  const pollTimedOut = ref(false)
  const pollError = ref("")

  /** 下载 409 后强制补轮询的作业（正常状态机已终态，但文件可能刚生成） */
  const forcedIds = ref<Record<string, true>>({})

  let timer: ReturnType<typeof setTimeout> | null = null
  let pollStartedAt: number | null = null
  let visibilityBound = false
  let disposed = false
  let sequence = 0

  const hasMore = computed(() => Boolean(nextCursorOf(page.value)))
  const activeCount = computed(
    () =>
      rows.value.filter(
        (job) =>
          !blockedIds.value[job.id] && (isActiveExportJob(job) || Boolean(forcedIds.value[job.id])),
      ).length,
  )

  const setNotice = (id: string, notice: ExportNotice | null): void => {
    const next = { ...notices.value }
    if (notice) next[id] = notice
    else delete next[id]
    notices.value = next
  }

  const markExpired = (id: string): void => {
    if (expiredIds.value[id]) return
    expiredIds.value = { ...expiredIds.value, [id]: true }
  }

  const markBlocked = (id: string): void => {
    if (blockedIds.value[id]) return
    blockedIds.value = { ...blockedIds.value, [id]: true }
  }

  const forcePoll = (id: string): void => {
    forcedIds.value = { ...forcedIds.value, [id]: true }
  }

  const clearForced = (id: string): void => {
    if (!forcedIds.value[id]) return
    const next = { ...forcedIds.value }
    delete next[id]
    forcedIds.value = next
  }

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const stopPolling = (message = ""): void => {
    clearTimer()
    polling.value = false
    pausedByHidden.value = false
    if (message) pollError.value = message
  }

  const isHidden = (): boolean =>
    typeof document !== "undefined" && document.visibilityState === "hidden"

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

  const hasWork = (): boolean =>
    rows.value.some(
      (job) =>
        !blockedIds.value[job.id] && (isActiveExportJob(job) || Boolean(forcedIds.value[job.id])),
    )

  const schedule = (): void => {
    clearTimer()
    if (!polling.value || disposed) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    timer = setTimeout(() => {
      void tick()
    }, intervalMs)
  }

  const ensurePolling = (restart = false): void => {
    if (disposed) return
    if (restart) {
      clearTimer()
      pollStartedAt = null
      pollTimedOut.value = false
      pollError.value = ""
    }
    if (!hasWork()) {
      clearTimer()
      polling.value = false
      pausedByHidden.value = false
      return
    }
    if (!polling.value) {
      polling.value = true
      pausedByHidden.value = false
    }
    bindVisibility()
    if (pollStartedAt === null) pollStartedAt = now()
    schedule()
  }

  const applyJob = (updated: ExportJob): void => {
    const index = rows.value.findIndex((row) => row.id === updated.id)
    if (index >= 0) {
      const next = [...rows.value]
      next[index] = updated
      rows.value = next
    } else {
      rows.value = [updated, ...rows.value]
    }

    if (updated.status === "FAILED") {
      clearForced(updated.id)
      setNotice(updated.id, {
        tone: "bad",
        text: "生成失败" + (updated.error_code ? "（" + updated.error_code + "）" : ""),
      })
      return
    }
    if (isJobExpired(updated, now())) {
      markExpired(updated.id)
      clearForced(updated.id)
      setNotice(updated.id, { tone: "bad", text: "已过期，请重新导出" })
      return
    }
    if (updated.downloadable) {
      clearForced(updated.id)
      setNotice(updated.id, null)
    }
  }

  const tick = async (): Promise<void> => {
    if (!polling.value || disposed) return
    if (pollStartedAt !== null && now() - pollStartedAt >= maxPollMs) {
      pollTimedOut.value = true
      stopPolling("自动刷新已超过 2 分钟，已停止；点「刷新」可继续查看。")
      return
    }

    const targets = rows.value.filter(
      (job) =>
        (isActiveExportJob(job) || Boolean(forcedIds.value[job.id])) && !blockedIds.value[job.id],
    )
    if (!targets.length) {
      stopPolling()
      return
    }

    const results = await Promise.all(targets.map((job) => getExportJob(job.id)))
    let failed: Problem | null = null

    for (let index = 0; index < results.length; index += 1) {
      const job = targets[index]
      const result = results[index]
      if (!job || !result) continue
      if (result.problem) {
        if (result.problem.status === 404) {
          markBlocked(job.id)
          clearForced(job.id)
          setNotice(job.id, { tone: "bad", text: "导出任务不存在或已删除" })
        } else if (result.problem.status === 410) {
          markExpired(job.id)
          clearForced(job.id)
          setNotice(job.id, { tone: "bad", text: "已过期，请重新导出" })
        } else if (!failed) {
          failed = result.problem
        }
        continue
      }
      if (result.data) applyJob(result.data)
    }

    if (failed) {
      stopPolling(problemMessage(failed))
      return
    }
    if (!hasWork()) {
      stopPolling()
      return
    }
    schedule()
  }

  const mergeRows = (items: ExportJob[], reset: boolean): void => {
    if (reset) {
      rows.value = items
      return
    }
    const seen = new Set(rows.value.map((row) => row.id))
    rows.value = [...rows.value, ...items.filter((item) => !seen.has(item.id))]
  }

  const load = async (mode: "reset" | "more" = "reset", cursor?: string): Promise<void> => {
    const seq = ++sequence
    if (mode === "reset") loading.value = true
    else loadingMore.value = true
    errorText.value = ""

    const result = await listExportJobs({ limit: 20, ...(cursor ? { cursor } : {}) })
    if (seq !== sequence) return

    if (mode === "reset") loading.value = false
    else loadingMore.value = false

    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      if (mode === "reset") {
        rows.value = []
        page.value = null
        stopPolling()
      }
      errorText.value = problemMessage(result.problem)
      return
    }

    forbidden.value = false
    const data = result.data
    page.value = data
    if (mode === "reset") {
      notices.value = {}
      expiredIds.value = {}
      blockedIds.value = {}
      forcedIds.value = {}
      pollTimedOut.value = false
      pollError.value = ""
      pollStartedAt = null
      mergeRows(data?.items ?? [], true)
    } else {
      mergeRows(data?.items ?? [], false)
    }
    ensurePolling(mode === "reset")
  }

  const refresh = (): Promise<void> => load("reset")

  const loadMore = (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || loadingMore.value) return Promise.resolve()
    return load("more", cursor)
  }

  const expiredOf = (job: ExportJob): boolean =>
    Boolean(expiredIds.value[job.id]) || isJobExpired(job, now())

  const blockedOf = (job: ExportJob): boolean => Boolean(blockedIds.value[job.id])

  const canDownload = (job: ExportJob): boolean =>
    !blockedOf(job) && !expiredOf(job) && job.status === "SUCCEEDED" && job.downloadable

  /**
   * 下载：409 → 「尚未完成」并继续轮询；410 → 标记过期并禁用；404 → 行级错误。
   * 返回 true 表示已触发下载（页面据此 toast）。
   */
  const download = async (job: ExportJob): Promise<boolean> => {
    setNotice(job.id, null)

    const result = await downloadExportJobFile(job)
    if (result.problem) {
      const status = result.problem.status
      if (status === 409) {
        forcePoll(job.id)
        setNotice(job.id, { tone: "warn", text: "尚未完成，请稍候…" })
        ensurePolling(true)
        return false
      }
      if (status === 410) {
        markExpired(job.id)
        clearForced(job.id)
        setNotice(job.id, { tone: "bad", text: "已过期，请重新导出" })
        return false
      }
      if (status === 404) {
        markBlocked(job.id)
        clearForced(job.id)
        setNotice(job.id, { tone: "bad", text: "导出任务不存在或已删除" })
        return false
      }
      setNotice(job.id, { tone: "bad", text: problemMessage(result.problem) })
      return false
    }

    if (result.skipped) {
      forcePoll(job.id)
      setNotice(job.id, { tone: "warn", text: "尚未完成，请稍候…" })
      ensurePolling(true)
      return false
    }

    setNotice(job.id, null)
    return true
  }

  onBeforeUnmount(() => {
    disposed = true
    clearTimer()
    if (visibilityBound && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange)
      visibilityBound = false
    }
  })

  return {
    rows,
    page,
    loading,
    loadingMore,
    errorText,
    forbidden,
    notices,
    expiredIds,
    blockedIds,
    polling,
    pausedByHidden,
    pollTimedOut,
    pollError,
    activeCount,
    hasMore,
    refresh,
    loadMore,
    download,
    expiredOf,
    blockedOf,
    canDownload,
  }
}
