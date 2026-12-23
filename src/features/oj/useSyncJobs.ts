/**
 * 后台同步作业编排（W3e-06）。
 *
 * - 列表：keyset 游标（管理员可看任意用户，普通用户仅自己）
 * - 触发：POST 202 + Retry-After → 用 Retry-After 轮询该作业直到终态
 * - 轮询：终态（SUCCEEDED/FAILED/EXPIRED）自动停；页面隐藏暂停；失败给人话（error_message 优先）
 */
import { getCurrentInstance, onBeforeUnmount, ref } from "vue"
import {
  createSyncJob,
  getSyncJob,
  listSyncJobs,
  type SyncJob,
  type SyncJobsQuery,
  type SyncJobStatus,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import { useCursorList } from "@/shared/composables/useCursorList"
import { formatUserIdentity } from "@/shared/utils/userIdentity"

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

/** 作业所属用户的可读身份；姓名与用户名都由后端解析，前端不猜、不拿 UUID 冒充姓名。 */
export const syncJobUserText = (
  job: Pick<SyncJob, "name" | "username"> | null | undefined,
): string => formatUserIdentity(job?.name, job?.username)

/** 详情中的辅助技术标识仍展示完整 UUID，但不作为用户身份主文案。 */
export const syncJobUserIdText = (job: Pick<SyncJob, "user_id"> | null | undefined): string =>
  job?.user_id?.trim() || "—"

export const useSyncJobs = (options: { maxPolls?: number } = {}) => {
  const maxPolls = options.maxPolls ?? 60

  const query = ref<SyncJobsQuery>({ limit: 20 })
  const list = useCursorList({
    fetchPage: (cursor) => listSyncJobs({ ...query.value, ...(cursor ? { cursor } : {}) }),
  })

  /** 当前轮询的作业（触发或手点「详情」时设置） */
  const current = ref<SyncJob | null>(null)
  const polling = ref(false)
  const polls = ref(0)
  const pausedByHidden = ref(false)
  const pollError = ref("")

  let timer: ReturnType<typeof setTimeout> | null = null
  let visibilityBound = false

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
      void list.refresh()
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
    await tick(intervalMs)
  }

  /** 换筛选：重置到第 1 页；undefined 的字段从 query 移除（清空用户/状态筛选时不残留旧值） */
  const applyQuery = async (next: Partial<SyncJobsQuery>): Promise<void> => {
    const merged: SyncJobsQuery = { ...query.value, ...next }
    for (const key of Object.keys(next) as (keyof SyncJobsQuery)[]) {
      if (next[key] === undefined) delete merged[key]
    }
    query.value = merged
    await list.reload()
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
      if (result.problem.status === 403) list.forbidden.value = true
      return problemMessage(result.problem)
    }
    if (result.data) {
      void list.refresh()
      await watchJob(result.data, Math.max(1, result.retryAfter) * 1000)
    }
    return ""
  }

  // 组件外调用（单测、脚本）没有生命周期可挂，跳过清理
  if (getCurrentInstance()) {
    onBeforeUnmount(() => {
      stopPolling()
      if (visibilityBound && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", onVisibilityChange)
        visibilityBound = false
      }
    })
  }

  return {
    query,
    ...list,
    current,
    polling,
    polls,
    pausedByHidden,
    pollError,
    applyQuery,
    trigger,
    watchJob,
    stopPolling,
  }
}
