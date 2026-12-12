// =============================================================================
// packages/userscript/src/sync.ts — 插件同步状态机（start → page → status）
//
// 契约来源：docs/架构重构/08 §2.9 + I-166（digest 算法）+ I-167（restart/generation）。
//
// 关键语义：
//   1. POST /api/plugin/sync-sessions：201=新建、200=同 request_id 重放/断点恢复；
//      expected_page 是断点续传的起点（1-based）。
//   2. 每页 POST /api/plugin/sync-sessions/{id}/pages：body 带 record/digest/has_next；
//      digest 必须与 I-166 逐字节一致（protocol.computePageDigest 是唯一实现）。
//   3. 回执 next_expected_page=1 且本次 page>1 ⇒ 服务端判定远端记录已变化，
//      从第 1 页重扫（客户端最多 PLUGIN_MAX_SYNC_RESTARTS 次；超限终止且**不自动重试**）。
//      I-167：sessions.generation 是绑定代次，restart 由 pages.restart 承载，
//      客户端不发送也不自行维护 generation，只按回执重扫。
//   4. 收到 409+SYNC_RESTART_EXCEEDED ⇒ 立即终止并提示稍后再试。
//   5. 页间按 page_delay_seconds 限速（两次上报的请求起点间隔 ≥ 该值）；等待期间
//      通过 PluginPageSource.prefetch 预取下一页，把「等」与「抓」重叠（在途 ≤2）；
//      用户暂停/取消在每页开始前检查，暂停返回 continuation（会话 token 30min TTL 内可继续）。
//
// 本文件不发请求给 OJ：页面抓取通过 PluginPageSource 端口注入（index.ts 提供真实实现，
// 模拟脚本注入 mock OJ）。
// =============================================================================

import {
  PLUGIN_MAX_SYNC_RESTARTS,
  PluginApiError,
  computePageDigest,
  isSyncRestartExceeded,
  toUserMessage,
  type PluginClient,
  type PluginPlatform,
  type PluginSyncRecord,
  type PluginSyncSessionState,
} from "./protocol"

/** 同步阶段（UI 直接按此渲染）。 */
export type SyncPhase =
  "idle" | "starting" | "syncing" | "restarting" | "paused" | "completed" | "cooldown" | "error"

/** 前端进度快照（不含任何凭据）。 */
export interface SyncProgress {
  phase: SyncPhase
  platform: PluginPlatform | null
  /** 服务端已确认接收的页数。 */
  pagesReceived: number
  /** 服务端已接收（去重后）的记录数。 */
  recordsReceived: number
  /** 下一待上传页（1-based）。 */
  nextPage: number
  /** 计划总页数（remote_count / per_page 向上取整；0=未知/空账号，随页数增长）。 */
  totalPages: number
  /** 本次已从第 1 页重扫的次数。 */
  restarts: number
  /** 可直接展示的中文状态。 */
  message: string
  /** 稳定错误码（UI 分支/排障用，不参与鉴权）。 */
  errorCode?: string
  /** 冷却/限流可重试时间（毫秒时间戳）。 */
  retryAt?: number
  /** 进行中的会话 id（完成后清空）。 */
  sessionId?: string
}

/** 单页抓取结果（来自 OJ 页面）。 */
export interface PluginPageSlice {
  records: PluginSyncRecord[]
  hasNext: boolean
  checkpoint?: string | null
}

/** OJ 页面端口：真实实现抓洛谷/QOJ，模拟脚本注入 fixture。 */
export interface PluginPageSource {
  readonly platform: PluginPlatform
  readonly perPage: number
  /** 远端报告的总条数（start 的 remote_count；决定服务端页数上限；0=未知）。 */
  remoteCount(): Promise<number>
  /** 读取第 page 页（1-based）。 */
  fetchPage(page: number): Promise<PluginPageSlice>
  /**
   * 可选：预取第 page 页（不等结果，抓取失败在 fetchPage 时抛出）。
   * 实现方必须自行限制在途抓取数（约定 ≤1，加上串行上报后同一时刻在途 ≤2）。
   */
  prefetch?(page: number): void
  /** 可选：丢弃已缓存/在途页（restart 重扫时调用，避免拿旧内容重扫）。 */
  reset?(): void
}

/** 断点续传所需的最小会话信息（不含凭据以外的任何内容；调用方负责不落明文日志）。 */
export interface SyncContinuation {
  requestId: string
  platform: PluginPlatform
  sessionId: string
  sessionToken: string
  expectedPage: number
  totalPages: number
  restarts: number
}

export type SyncResult =
  | { status: "completed"; state: PluginSyncSessionState; progress: SyncProgress }
  | { status: "paused"; continuation: SyncContinuation; progress: SyncProgress }

/** 同步流程自身错误（不是 HTTP 错误）。 */
export class SyncRunError extends Error {
  readonly code: string
  readonly retryAt?: number

  constructor(code: string, message: string, retryAt?: number) {
    super(message)
    this.name = "SyncRunError"
    this.code = code
    this.retryAt = retryAt
  }
}

export interface RunSyncOptions {
  client: PluginClient
  /** device token（90 天；绝不打印）。 */
  token: string
  source: PluginPageSource
  /** 断点 request_id：同 id 重放会恢复服务端会话（由 index 持久化到 GM）。 */
  requestId: string
  /** 已有会话（断点续传时传入；不传则重新 start）。 */
  session?: SyncContinuation | null
  onProgress?: (progress: SyncProgress) => void
  now?: () => number
  sleep?: (milliseconds: number) => Promise<void>
  /** 每页开始前询问是否暂停（true ⇒ 返回 paused + continuation）。 */
  shouldPause?: () => boolean
  /** 每页开始前询问是否取消（true ⇒ 返回 paused，调用方丢弃 continuation）。 */
  isCancelled?: () => boolean
}

/** 默认每页之间等待的上限（服务端 page_delay_seconds 换算；防误配置卡死）。 */
export const MAX_PAGE_DELAY_SECONDS = 60

const defaultSleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds))

export function createInitialProgress(platform: PluginPlatform | null = null): SyncProgress {
  return {
    phase: "idle",
    platform,
    pagesReceived: 0,
    recordsReceived: 0,
    nextPage: 1,
    totalPages: 0,
    restarts: 0,
    message: "未同步：点「开始同步」上传你的提交记录。",
  }
}

function plannedPages(remoteCount: number, perPage: number): number {
  if (perPage <= 0 || remoteCount <= 0) return 0
  return Math.ceil(remoteCount / perPage)
}

/** 抓取结果校验：越界/重复 id 都视为 OJ 页面异常（不做静默修正）。 */
function validateSlice(slice: PluginPageSlice, perPage: number, page: number): void {
  if (!Array.isArray(slice.records)) {
    throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：第 " + page + " 页不是记录数组。")
  }
  if (slice.records.length > perPage) {
    throw new SyncRunError(
      "SOURCE_INVALID",
      "OJ 页面解析失败：第 " +
        page +
        " 页记录数 " +
        slice.records.length +
        " 超过每页上限 " +
        perPage +
        "。",
    )
  }
  const seen = new Set<string>()
  for (const record of slice.records) {
    if (
      !record ||
      typeof record.external_submit_id !== "string" ||
      record.external_submit_id === ""
    ) {
      throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：存在缺少提交号的记录。")
    }
    if (seen.has(record.external_submit_id)) {
      throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：同一页出现重复提交号。")
    }
    seen.add(record.external_submit_id)
  }
  if (typeof slice.hasNext !== "boolean") {
    throw new SyncRunError("SOURCE_INVALID", "OJ 页面解析失败：缺少 has_next 信息。")
  }
}

/** 错误分类：UI 据此显示冷却倒计时 / 重新授权 / 升级插件。 */
export interface SyncErrorInfo {
  message: string
  errorCode: string
  retryAt?: number
  /** true ⇒ 阶段显示为冷却（可等待后重试），否则 blocking error。 */
  cooldown: boolean
}

const COOLDOWN_DEFAULT_SECONDS = 5 * 60

export function describeSyncError(error: unknown, nowMs: number = Date.now()): SyncErrorInfo {
  if (isSyncRestartExceeded(error)) {
    return {
      message: "同步重启次数已达上限，请稍后再试。",
      errorCode: "SYNC_RESTART_EXCEEDED",
      cooldown: false,
    }
  }
  if (error instanceof PluginApiError) {
    if (error.kind === "unauthorized") {
      return {
        message: "同步凭据已失效：请回到 JUFE Algo 网页重新授权。",
        errorCode: error.code ?? "UNAUTHORIZED",
        cooldown: false,
      }
    }
    if (error.kind === "upgrade-required") {
      return {
        message: "插件协议版本过旧：请升级到最新版脚本后重试。",
        errorCode: error.code ?? "UPGRADE_REQUIRED",
        cooldown: false,
      }
    }
    if (
      error.kind === "rate-limited" ||
      (error.kind === "conflict" && error.retryAfterSeconds !== undefined)
    ) {
      const seconds = error.retryAfterSeconds ?? COOLDOWN_DEFAULT_SECONDS
      return {
        message: error.message,
        errorCode: error.code ?? "RATE_LIMITED",
        retryAt: nowMs + seconds * 1000,
        cooldown: true,
      }
    }
    if (
      error.kind === "conflict" &&
      (error.code === "SYNC_COOLDOWN" || error.code === "SYNC_IN_PROGRESS")
    ) {
      return {
        message: error.message,
        errorCode: error.code,
        retryAt: nowMs + COOLDOWN_DEFAULT_SECONDS * 1000,
        cooldown: true,
      }
    }
    if (error.kind === "network" || error.kind === "timeout") {
      return { message: error.message, errorCode: error.code ?? "NETWORK_ERROR", cooldown: false }
    }
    return {
      message: error.message,
      errorCode: error.code ?? "SYNC_UNAVAILABLE",
      cooldown: false,
    }
  }
  if (error instanceof SyncRunError) {
    return {
      message: error.message,
      errorCode: error.code,
      retryAt: error.retryAt,
      cooldown: false,
    }
  }
  if (error instanceof Error) {
    const code =
      typeof (error as { code?: unknown }).code === "string"
        ? String((error as { code?: string }).code)
        : "OJ_PAGE_ERROR"
    return { message: error.message || toUserMessage(error), errorCode: code, cooldown: false }
  }
  return { message: toUserMessage(error), errorCode: "UNKNOWN", cooldown: false }
}

/** 自动同步：0=关闭；可选 6~12 小时；只在平台页面打开时生效（由 index 调用时机保证）。 */
export const DEFAULT_AUTO_SYNC_HOURS = 6
/** 自动同步的最短间隔（小时）：低于它一律按 6 小时算（旧存值 1..5 保留兼容）。 */
export const MIN_AUTO_SYNC_HOURS = 6
export const MAX_AUTO_SYNC_HOURS = 12
export const HOUR_MS = 60 * 60 * 1000

/** 面板下拉的可选间隔（0=关闭，其后 6~12；顺序即展示顺序）。 */
export const AUTO_SYNC_HOUR_OPTIONS: readonly number[] = [
  0,
  MIN_AUTO_SYNC_HOURS,
  7,
  8,
  9,
  10,
  11,
  MAX_AUTO_SYNC_HOURS,
]

/**
 * 归一自动同步间隔：0=关闭（必须先判，否则会被下限钳成 6）；6~12 原值；
 * 旧存值 1~5 钳到 6；其它（负数/小数/超上限/非数字）回落默认 6。
 */
export function normalizeAutoSyncHours(value: unknown): number {
  if (typeof value !== "number" || !Number.isInteger(value)) return DEFAULT_AUTO_SYNC_HOURS
  if (value === 0) return 0
  if (value >= MIN_AUTO_SYNC_HOURS && value <= MAX_AUTO_SYNC_HOURS) return value
  if (value > 0 && value < MIN_AUTO_SYNC_HOURS) return MIN_AUTO_SYNC_HOURS
  return DEFAULT_AUTO_SYNC_HOURS
}

export function shouldAutoSync(input: {
  hours: number
  lastSuccessfulSyncAt?: number
  now: number
}): boolean {
  if (input.hours === 0) return false
  if (input.lastSuccessfulSyncAt === undefined) return true
  return input.now - input.lastSuccessfulSyncAt >= input.hours * HOUR_MS
}

/**
 * 跑完一次同步（start → pages → status）。
 *
 * 成功返回 completed（附带服务端最终状态）；用户暂停/取消返回 paused + continuation。
 * 失败抛出 PluginApiError / SyncRunError / OJ 页面错误，同时通过 onProgress 给出最终错误态。
 */
export async function runSync(options: RunSyncOptions): Promise<SyncResult> {
  const now = options.now ?? (() => Date.now())
  const sleep = options.sleep ?? defaultSleep
  const source = options.source
  const platform = source.platform
  const perPage = source.perPage

  let progress: SyncProgress = createInitialProgress(platform)
  const emit = (patch: Partial<SyncProgress>): SyncProgress => {
    progress = { ...progress, ...patch }
    options.onProgress?.(progress)
    return progress
  }

  let session = options.session ?? null
  let pageDelayMs = 0
  let totalPages = session?.totalPages ?? 0
  let restarts = session?.restarts ?? 0
  let currentPage = session?.expectedPage ?? 1

  const interruption = (): void => {
    if (options.isCancelled?.()) {
      throw new SyncRunError("CANCELLED", "同步已取消。")
    }
    if (options.shouldPause?.()) {
      throw new SyncRunError("PAUSED", "同步已暂停。")
    }
  }

  const continuation = (): SyncContinuation => {
    if (!session) throw new SyncRunError("NO_SESSION", "没有可继续的同步会话。")
    return {
      requestId: options.requestId,
      platform,
      sessionId: session.sessionId,
      sessionToken: session.sessionToken,
      expectedPage: currentPage,
      totalPages,
      restarts,
    }
  }

  try {
    if (!session) {
      emit({ phase: "starting", message: "正在统计提交记录…" })
      const remoteCount = await source.remoteCount()
      const pages = plannedPages(remoteCount, perPage)
      totalPages = pages
      emit({ phase: "starting", message: "正在创建同步会话…", totalPages })
      const started = await options.client.createSyncSession({
        token: options.token,
        platform,
        requestId: options.requestId,
        perPage,
        remoteCount,
      })
      const limits = started.session.limits
      const maxPages = limits.max_pages > 0 ? limits.max_pages : pages
      if (pages > maxPages) {
        throw new SyncRunError(
          "PAGE_LIMIT",
          "记录数超过单次同步上限（" +
            maxPages +
            " 页 / " +
            limits.max_records +
            " 条），本次已停止；请稍后再试或联系管理员。",
        )
      }
      pageDelayMs =
        Math.min(
          MAX_PAGE_DELAY_SECONDS,
          Math.max(0, Math.floor(started.session.page_delay_seconds)),
        ) * 1000
      session = {
        requestId: options.requestId,
        platform,
        sessionId: started.session.session_id,
        sessionToken: started.session.session_token,
        expectedPage: started.session.expected_page,
        totalPages,
        restarts,
      }
      currentPage = started.session.expected_page
      emit({
        phase: "syncing",
        sessionId: session.sessionId,
        nextPage: currentPage,
        totalPages,
        message: started.replayed
          ? "已恢复上次同步，从第 " + currentPage + " 页继续。"
          : "开始同步…",
      })
    } else {
      emit({
        phase: "syncing",
        sessionId: session.sessionId,
        nextPage: currentPage,
        totalPages,
        restarts,
        message: "继续上次同步，从第 " + currentPage + " 页接着上传。",
      })
    }

    // 页间节流以「上报的请求起点」计时：两次上报起点间隔 ≥ page_delay_seconds。
    // 等待之前先让 source 预取当前页，等待期间再把下一页预取出去，抓取与等待/上报重叠。
    let nextSubmitAt = 0
    let emptyPageSent = false
    while (true) {
      interruption()
      source.prefetch?.(currentPage)
      const waitMs = nextSubmitAt - now()
      if (waitMs > 0) {
        emit({
          phase: "syncing",
          nextPage: currentPage,
          message:
            "限速等待 " + Math.ceil(waitMs / 1000) + " 秒后继续（第 " + currentPage + " 页）…",
        })
        await sleep(waitMs)
        interruption()
      }

      emit({
        phase: "syncing",
        nextPage: currentPage,
        message: "正在读取第 " + currentPage + " 页…",
      })
      const slice = await source.fetchPage(currentPage)
      validateSlice(slice, perPage, currentPage)
      if (slice.records.length === 0 && !slice.hasNext) {
        if (emptyPageSent) {
          throw new SyncRunError(
            "PAGE_LIMIT",
            "远端记录数与服务端预期不一致：已到最后一页但服务端仍要求继续上传。",
          )
        }
        emptyPageSent = true
      }
      const digest = await computePageDigest(slice.records)
      // 预取下一页与上报并行：在途 = 1 个抓取 + 1 个上报（≤2）；
      // 已到计划末页就不再预取，避免多抓一个空页。
      if (totalPages <= 0 || currentPage + 1 <= totalPages) {
        source.prefetch?.(currentPage + 1)
      }
      const submittedAt = now()
      const receipt = await options.client.submitPage({
        sessionToken: session.sessionToken,
        sessionId: session.sessionId,
        page: currentPage,
        records: slice.records,
        hasNext: slice.hasNext,
        checkpoint: slice.checkpoint,
        digest,
      })
      nextSubmitAt = submittedAt + pageDelayMs

      if (!receipt.duplicated) {
        progress = {
          ...progress,
          pagesReceived: progress.pagesReceived + 1,
          recordsReceived: progress.recordsReceived + receipt.accepted,
        }
      }
      if (receipt.completed) {
        const state = await readFinalState(options.client, session, receipt)
        const finalProgress = emit({
          phase: "completed",
          sessionId: undefined,
          nextPage: 1,
          pagesReceived: state.pages_received,
          recordsReceived: state.records_received,
          message:
            "同步完成：服务端已接收 " +
            state.records_received +
            " 条记录（" +
            state.pages_received +
            " 页）。",
        })
        return { status: "completed", state, progress: finalProgress }
      }

      const nextExpected = receipt.next_expected_page ?? currentPage + 1
      if (nextExpected === 1 && currentPage > 1) {
        restarts += 1
        if (restarts > PLUGIN_MAX_SYNC_RESTARTS) {
          throw new SyncRunError(
            "RESTART_EXCEEDED",
            "同步重启次数已达上限（最多 " + PLUGIN_MAX_SYNC_RESTARTS + " 次），请稍后再试。",
          )
        }
        // 远端内容已变：丢掉已缓存/在途页，第 1 页必须重新抓（不拿旧内容重扫）。
        source.reset?.()
        currentPage = 1
        emit({
          phase: "restarting",
          restarts,
          nextPage: 1,
          message:
            "远端记录发生变化，从第 1 页重扫（第 " +
            restarts +
            "/" +
            PLUGIN_MAX_SYNC_RESTARTS +
            " 次）。",
        })
        continue
      }
      if (nextExpected <= currentPage) {
        throw new SyncRunError(
          "PAGE_ORDER",
          "服务端回执页码异常（next_expected_page=" + nextExpected + "），已停止本次同步。",
        )
      }
      currentPage = nextExpected
      if (totalPages > 0 && currentPage > totalPages + 1) {
        throw new SyncRunError("PAGE_LIMIT", "服务端要求的页码超过远端总页数，已停止本次同步。")
      }
      if (totalPages === 0 && slice.hasNext) {
        // 远端总数未知（如 QOJ 页面没有 count）：给进度条一个随页数增长的已知下界。
        totalPages = currentPage
      }
      emit({
        phase: "syncing",
        nextPage: currentPage,
        pagesReceived: progress.pagesReceived,
        recordsReceived: progress.recordsReceived,
        restarts,
        message: "已上传 " + progress.pagesReceived + " 页，继续第 " + currentPage + " 页…",
      })
    }
  } catch (error) {
    if (error instanceof SyncRunError && error.code === "PAUSED") {
      const paused = emit({
        phase: "paused",
        nextPage: currentPage,
        sessionId: session?.sessionId,
        message: "已暂停：点「继续同步」从第 " + currentPage + " 页接着上传。",
      })
      return { status: "paused", continuation: continuation(), progress: paused }
    }
    if (error instanceof SyncRunError && error.code === "CANCELLED") {
      emit({
        phase: "idle",
        nextPage: currentPage,
        sessionId: session?.sessionId,
        message: "已取消同步：下次点「开始同步」会从服务端断点继续。",
      })
      return { status: "paused", continuation: continuation(), progress }
    }
    const info = describeSyncError(error, now())
    emit({
      phase: info.cooldown ? "cooldown" : "error",
      errorCode: info.errorCode,
      retryAt: info.retryAt,
      nextPage: currentPage,
      sessionId: session?.sessionId,
      message: info.message,
    })
    if (error instanceof PluginApiError || error instanceof SyncRunError) throw error
    throw new SyncRunError(info.errorCode, info.message, info.retryAt)
  }
}

/** 结束时再读一次会话状态（GET status）；读不到时用回执数据兜底，不让成功变失败。 */
async function readFinalState(
  client: PluginClient,
  session: SyncContinuation,
  receipt: { page: number; accepted: number },
): Promise<PluginSyncSessionState> {
  try {
    return await client.getSyncSession({
      sessionToken: session.sessionToken,
      sessionId: session.sessionId,
    })
  } catch {
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString()
    return {
      session_id: session.sessionId,
      platform: session.platform,
      status: "DONE",
      pages_received: receipt.page,
      records_received: receipt.accepted,
      expected_page: receipt.page,
      completed: true,
      expires_at: expiresAt,
      last_error: null,
    }
  }
}
