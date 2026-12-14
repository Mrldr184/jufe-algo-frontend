/**
 * 后台同步作业编排（W3e-06）。
 *
 * - 列表：keyset 游标（管理员可看任意用户，普通用户仅自己）
 * - 触发：POST 202 + Retry-After → 用 Retry-After 轮询该作业直到终态
 * - 轮询：终态（SUCCEEDED/FAILED/EXPIRED）自动停；页面隐藏暂停；失败给人话（error_message 优先）
 */
import { computed, onBeforeUnmount, ref } from "vue"
import {
  createSyncJob,
  getSyncJob,
  listSyncJobs,
  type SyncJob,
  type SyncJobsPage,
  type SyncJobsQuery,
  type SyncJobStatus,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"

const cursorOfLink = (link: string | undefined): string | undefined => {
  if (!link) return undefined
  const index = link.indexOf("cursor=")
  return index < 0 ? undefined : link.slice(index + "cursor=".length)
}

/** 终态：不再轮询 */
export const isTerminalStatus = (status?: SyncJobStatus | string | null): boolean =>
  status === "SUCCEEDED" || status === "FAILED" || status === "EXPIRED"

export const SYNC_JOB_STATUS_TEXT: Record<string, string> = {
  QUEUED: "排队中",
  RUNNING: "执行中",
  SUCCEEDED: "成功",
  FAILED: "失败",
  EXPIRED: "已过期",
}

export const syncJobStatusText = (status?: string | null): string => {
  const key = typeof status === "string" ? status : ""
  return SYNC_JOB_STATUS_TEXT[key] ?? (key || "未知")
}

export const syncJobStatusTone = (status?: string | null): "ok" | "wait" | "none" | "bad" => {
  switch (status) {
    case "SUCCEEDED":
      return "ok"
    case "QUEUED":
    case "RUNNING":
      return "wait"
    case "FAILED":
    case "EXPIRED":
      return "bad"
    default:
      return "none"
  }
}

export const SYNC_JOB_KIND_TEXT: Record<string, string> = {
  CRON: "定时",
  MANUAL: "手动",
  BIND: "绑定补投",
  REBUILD: "重建",
}

export const syncJobKindText = (kind?: string | null): string => {
  const key = typeof kind === "string" ? kind : ""
  return SYNC_JOB_KIND_TEXT[key] ?? (key || "未知")
}

/** 耗时（created→finished）；未完成返回 "—"，不写 0 */
export const syncJobDurationText = (job: SyncJob | null): string => {
  if (!job?.started_at || !job.finished_at) return "—"
  const start = new Date(job.started_at).getTime()
  const end = new Date(job.finished_at).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return "—"
  const seconds = Math.round((end - start) / 1000)
  if (seconds < 60) return seconds + " 秒"
  const minutes = Math.floor(seconds / 60)
  return minutes + " 分 " + (seconds % 60) + " 秒"
}

export const useSyncJobs = (options: { maxPolls?: number } = {}) => {
  const maxPolls = options.maxPolls ?? 60

  const query = ref<SyncJobsQuery>({ limit: 20 })
  const rows = ref<SyncJob[]>([])
  const page = ref<SyncJobsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)

  /** 当前轮询的作业（触发或手点「详情」时设置） */
  const current = ref<SyncJob | null>(null)
  const polling = ref(false)
  const polls = ref(0)
  const pausedByHidden = ref(false)
  const pollError = ref("")

  let timer: ReturnType<typeof setTimeout> | null = null
  let visibilityBound = false

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const clearTimer = (): void => {
    if (timer !== null) {
      clearTimeout(timer)
      timer = null
    }
  }

  const stopPolling = (): void => {
    clearTimer()
    polling.value = false
    pausedByHidden.value = false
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

  const schedule = (intervalMs = 5000): void => {
    clearTimer()
    if (!polling.value) return
    if (isHidden()) {
      pausedByHidden.value = true
      return
    }
    timer = setTimeout(() => {
      void tick(intervalMs)
    }, intervalMs)
  }

  const tick = async (intervalMs = 5000): Promise<void> => {
    if (!polling.value || !current.value) return
    if (polls.value >= maxPolls) {
      stopPolling()
      pollError.value = "暂时读不到最新进度，可稍后点「立即刷新」再看。"
      return
    }
    polls.value += 1
    const result = await getSyncJob(current.value.id)
    if (result.problem) {
      stopPolling()
      pollError.value = problemMessage(result.problem)
      return
    }
    current.value = result.data
    if (isTerminalStatus(current.value?.status)) {
      stopPolling()
      void refresh()
      return
    }
    schedule(intervalMs)
  }

  /** 开始轮询某个作业 */
  const watchJob = async (job: SyncJob, intervalMs = 5000): Promise<void> => {
    stopPolling()
    current.value = job
    polls.value = 0
    pollError.value = ""
    polling.value = true
    bindVisibility()
    bindVisibility()
    await tick(intervalMs)
  }

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listSyncJobs({ ...query.value, ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    rows.value = result.data?.items ?? []
    page.value = result.data
  }

  const refresh = async (): Promise<void> => load(cursorOfLink(trail.value.current))

  const applyQuery = async (next: Partial<SyncJobsQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    trail.value = trailBack(trail.value)
    await load(cursorOfLink(trail.value.current))
  }

  /** 触发作业：202 → 用 Retry-After 轮询 */
  const trigger = async (
    kind: "MANUAL" | "REBUILD" = "MANUAL",
    platform?: string | null,
  ): Promise<string> => {
    const result = await createSyncJob({
      kind,
      ...(platform ? { platform: platform as never } : {}),
    })
    if (result.problem) {
      if (result.problem.status === 403) forbidden.value = true
      return problemMessage(result.problem)
    }
    if (result.data) {
      void refresh()
      await watchJob(result.data, Math.max(1, result.retryAfter) * 1000)
    }
    return ""
  }

  onBeforeUnmount(() => {
    stopPolling()
    if (visibilityBound && typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange)
      visibilityBound = false
    }
  })

  return {
    query,
    rows,
    page,
    loading,
    errorText,
    forbidden,
    current,
    polling,
    polls,
    pausedByHidden,
    pollError,
    hasNext,
    hasPrev,
    depth,
    load,
    refresh,
    applyQuery,
    goNext,
    goPrev,
    trigger,
    watchJob,
    stopPolling,
  }
}
