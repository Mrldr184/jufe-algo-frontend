// =============================================================================
// packages/userscript/src/sync.ts — 插件同步状态机（start → page → status）
//
// 职责：驱动一次同步会话（创建/恢复会话 → 逐页抓取并上报 → 读最终状态），处理断点续传、
//       限速与预取、restart ≤3、暂停/取消，以及把任意异常归类为可执行的中文原因与下一步。
// 不负责：HTTP 细节与 401 码解析（protocol.ts）、OJ 页面抓取（ojpages.ts）、request_id 持久化与
//       401 自愈重试（index.ts）、面板渲染（ui.ts）。
// 依赖：protocol 的 PluginClient/PluginApiError/computePageDigest、copy.ts 文案。
// 约束：
//   · digest 与后端逐字节一致（protocol.computePageDigest 是唯一实现）；
//   · 不在本层直接访问 GM 存储/OJ 网络，页面由 PluginPageSource 端口注入；
//   · 会话 token 只存在内存 continuation 里（30 分钟 TTL，不持久化）；
//   · 人机验证/登录失效/账号不符/解析失败/restart 超限/limit 超限一律不自动重试；
//   · 会话失效（PLUGIN_SYNC_SESSION_INVALID / 旧后端会话 401）不在这里报错，交由 index.ts 清
//     request_id 并用新 id 自动重开一次，避免把面板钉在错误态。
//
// 关键语义：
//   1. POST /api/plugin/sync-sessions：201=新建、200=同 request_id 重放/断点恢复；
//      expected_page 是断点续传的起点（1-based）；终态重放返回非 ACTIVE 状态且 session_token 为空。
//   2. 每页 POST /api/plugin/sync-sessions/{id}/pages：body 带 records/digest/has_next。
//   3. 回执 next_expected_page=1 且本次 page>1 ⇒ 服务端判定远端记录已变化，
//      从第 1 页重扫（最多 PLUGIN_MAX_SYNC_RESTARTS 次；超限终止且不自动重试）。
//      客户端不发送也不维护 generation，只按回执重扫。
//   4. 收到 409 + SYNC_RESTART_EXCEEDED（或后端收敛后的 409 同义 detail）⇒ 立即终止并提示稍后再试。
//   5. 页间按 page_delay_seconds 限速（两次上报请求起点间隔 ≥ 该值，60s 上限防误配置）；
//      等待期间通过 PluginPageSource.prefetch 预取下一页（在途 ≤2）；暂停/取消在每页开始前检查。
// =============================================================================

import { copy, joinErrorCopy, type ErrorCopy } from "./copy"
import {
  PLUGIN_MAX_SYNC_RESTARTS,
  PLUGIN_SYNC_SESSION_INVALID_CODE,
  PluginApiError,
  computePageDigest,
  isAuthorizationInvalidError,
  isSessionInvalidError,
  isSyncRestartExceeded,
  toUserMessage,
  type PluginClient,
  type PluginPlatform,
  type PluginSyncRecord,
  type PluginSyncSessionState,
} from "./protocol"

/** 同步阶段（UI 直接按此渲染）。interrupted = 会话结束/过期后的中性可操作态，不是错误。 */
export type SyncPhase =
  | "idle"
  | "starting"
  | "syncing"
  | "restarting"
  | "paused"
  | "interrupted"
  | "completed"
  | "cooldown"
  | "error"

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
  /** 可直接展示的中文状态（错误态为原因）。 */
  message: string
  /** 错误态/冷却态的下一步动作（单独展示，与 message 合成完整说明）。 */
  nextStep?: string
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

/** OJ 页面端口：真实实现抓洛谷/QOJ/AtCoder，模拟脚本注入 fixture。 */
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
  /** device token（永久有效至撤销；绝不打印）。 */
  token: string
  /** 本次同步发现的 OJ 账号标识；新会话 start 时上报，用于主页 OJ 账号。 */
  account?: string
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
    message: copy.sync.initial,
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

/** 错误分类：UI 据此显示颜色（error / cooldown）、原因（message）与下一步（nextStep）。 */
export interface SyncErrorInfo {
  /** 原因（简短，直接把发生了什么告诉用户）。 */
  reason: string
  /** 下一步该做什么。 */
  nextStep: string
  /** 原因 + 下一步拼成的完整说明（可直接展示给不支持分行的场景）。 */
  message: string
  errorCode: string
  retryAt?: number
  /** true ⇒ 阶段显示为冷却（可等待后重试），否则 blocking error。 */
  cooldown: boolean
}

const COOLDOWN_DEFAULT_SECONDS = 5 * 60

function errorCopyInfo(
  info: ErrorCopy,
  errorCode: string,
  extra: { retryAt?: number; cooldown?: boolean } = {},
): SyncErrorInfo {
  return {
    reason: info.reason,
    nextStep: info.nextStep,
    message: joinErrorCopy(info),
    errorCode,
    retryAt: extra.retryAt,
    cooldown: extra.cooldown ?? false,
  }
}

function errorText(value: string | undefined): string {
  return (value ?? "").trim()
}

function isOjErrorCode(code: string): boolean {
  return (
    code === "LOGIN_REQUIRED" ||
    code === "CHALLENGE" ||
    code === "LAYOUT_CHANGED" ||
    code === "ACCOUNT_MISMATCH" ||
    code === "PAGE_UNAVAILABLE" ||
    code === "PAGE_LIMIT"
  )
}

/**
 * 任意异常 → 用户能照着做的原因 + 下一步。
 *
 * 分类顺序即优先级：本地/服务端明确码优先，其次按上下文（credential 已由 protocol 标注），
 * 最后落到通用文案；不解析 detail 文案作机器码，只在服务端把 domain code 收敛成 409/422 通用码时
 * 用 detail 里的固定关键词识别 restart/limit/账号冲突等已知业务错误。
 */
export function describeSyncError(error: unknown, nowMs: number = Date.now()): SyncErrorInfo {
  if (error instanceof SyncRunError) {
    switch (error.code) {
      case "SYNC_SESSION_ENDED":
        return errorCopyInfo(copy.errors.sessionInvalid, error.code)
      case "RESTART_EXCEEDED":
        return errorCopyInfo(copy.errors.restartExceeded, error.code)
      case "PAGE_LIMIT":
        return errorCopyInfo(copy.errors.limitExceeded, error.code)
      case "PAGE_ORDER":
        return errorCopyInfo(copy.errors.pageOrder, error.code)
      case "SOURCE_INVALID":
        return errorCopyInfo(copy.errors.sourceInvalid, error.code)
      case "NO_SESSION":
        return errorCopyInfo(copy.errors.noSession, error.code)
      case "PAUSED":
      case "CANCELLED":
        return errorCopyInfo(copy.errors.cancelled, error.code)
      default:
        break
    }
  }

  if (isSyncRestartExceeded(error)) {
    return errorCopyInfo(copy.errors.restartExceeded, "SYNC_RESTART_EXCEEDED")
  }

  if (error instanceof PluginApiError) {
    const code = error.code
    const detail = errorText(error.detail)
    const message = errorText(error.message)

    if (isSessionInvalidError(error)) {
      return errorCopyInfo(copy.errors.sessionInvalid, code ?? PLUGIN_SYNC_SESSION_INVALID_CODE)
    }
    if (isAuthorizationInvalidError(error)) {
      return errorCopyInfo(copy.errors.authorizationInvalid, code ?? "PLUGIN_AUTHORIZATION_INVALID")
    }
    if (error.kind === "unauthorized") {
      // 无法判定凭证上下文时按设备授权失效处理（最终会要求重新连接，而不是无限重试 401）。
      return errorCopyInfo(copy.errors.authorizationInvalid, code ?? "UNAUTHORIZED")
    }
    if (error.kind === "upgrade-required") {
      return errorCopyInfo(copy.errors.upgradeRequired, code ?? "UPGRADE_REQUIRED")
    }
    if (
      error.kind === "rate-limited" ||
      (error.kind === "conflict" && error.retryAfterSeconds !== undefined)
    ) {
      const seconds = error.retryAfterSeconds ?? COOLDOWN_DEFAULT_SECONDS
      const reason = detail || copy.errors.rateLimited.reason
      return errorCopyInfo(
        { reason, nextStep: copy.errors.rateLimited.nextStep },
        code ?? "RATE_LIMITED",
        { retryAt: nowMs + seconds * 1000, cooldown: true },
      )
    }
    if (error.kind === "conflict" && (code === "SYNC_COOLDOWN" || code === "SYNC_IN_PROGRESS")) {
      return errorCopyInfo(
        { reason: copy.errors.busy.reason, nextStep: copy.errors.rateLimited.nextStep },
        code,
        { retryAt: nowMs + COOLDOWN_DEFAULT_SECONDS * 1000, cooldown: true },
      )
    }
    if (
      error.kind === "conflict" &&
      (code === "SYNC_SESSION_BUSY" ||
        code === "SYNC_STATE_CONFLICT" ||
        detail.includes("已有同步") ||
        detail.includes("状态已变化"))
    ) {
      return errorCopyInfo(
        {
          reason: detail || copy.errors.busy.reason,
          nextStep: copy.errors.busy.nextStep,
        },
        code ?? "SYNC_SESSION_BUSY",
      )
    }
    if (
      error.kind === "conflict" &&
      (detail.includes("页面变化") || detail.includes("重启次数") || message.includes("重启次数"))
    ) {
      return errorCopyInfo(copy.errors.restartExceeded, code ?? "SYNC_RESTART_EXCEEDED")
    }
    if (error.kind === "unprocessable") {
      if (
        detail.includes("另一个 OJ 账号") ||
        detail.includes("另一个账号") ||
        (code ?? "").includes("ACCOUNT")
      ) {
        return errorCopyInfo(copy.errors.accountConflict, code ?? "UNPROCESSABLE")
      }
      if (
        code === "SYNC_LIMIT_EXCEEDED" ||
        detail.includes("超过上限") ||
        detail.includes("超过单次")
      ) {
        return errorCopyInfo(copy.errors.limitExceeded, code ?? "SYNC_LIMIT_EXCEEDED")
      }
      if (code === "SYNC_DIGEST_MISMATCH" || detail.includes("摘要校验失败")) {
        return errorCopyInfo(copy.errors.digestMismatch, code ?? "SYNC_DIGEST_MISMATCH")
      }
      if (code === "SYNC_PAGE_ORDER" || detail.includes("页顺序")) {
        return errorCopyInfo(copy.errors.pageOrder, code ?? "SYNC_PAGE_ORDER")
      }
      if (detail.includes("授权规则") || message.includes("授权规则")) {
        return errorCopyInfo(copy.errors.riskVersion, code ?? "UNPROCESSABLE")
      }
      return errorCopyInfo(
        {
          reason: detail || message || copy.errors.requestRejected.reason,
          nextStep: copy.errors.requestRejected.nextStep,
        },
        code ?? "UNPROCESSABLE",
      )
    }
    if (error.kind === "network") {
      return errorCopyInfo(copy.errors.network, code ?? "NETWORK_ERROR")
    }
    if (error.kind === "timeout") {
      return errorCopyInfo(copy.errors.timeout, code ?? "TIMEOUT")
    }
    if (error.kind === "server") {
      return errorCopyInfo(
        {
          reason: detail || copy.errors.server.reason,
          nextStep: copy.errors.server.nextStep,
        },
        code ?? "SERVER_ERROR",
      )
    }
    if (error.kind === "not-found") {
      return errorCopyInfo(
        {
          reason: detail || copy.errors.notFound.reason,
          nextStep: copy.errors.notFound.nextStep,
        },
        code ?? "NOT_FOUND",
      )
    }
    if (error.kind === "protocol") {
      return errorCopyInfo(copy.errors.protocol, code ?? "PROTOCOL_ERROR")
    }
    if (error.kind === "invalid-input" || error.kind === "bad-request") {
      return errorCopyInfo(
        {
          reason: detail || message || copy.errors.invalidInput.reason,
          nextStep: copy.errors.invalidInput.nextStep,
        },
        code ?? "INVALID_INPUT",
      )
    }
    return errorCopyInfo(
      {
        reason: detail || message || copy.errors.unknown.reason,
        nextStep: copy.errors.unknown.nextStep,
      },
      code ?? "SYNC_UNAVAILABLE",
    )
  }

  if (error instanceof Error) {
    const code =
      typeof (error as { code?: unknown }).code === "string"
        ? String((error as { code?: string }).code)
        : "OJ_PAGE_ERROR"
    if (code === "LOGIN_REQUIRED") return errorCopyInfo(copy.errors.loginRequired, code)
    if (code === "CHALLENGE") return errorCopyInfo(copy.errors.challenge, code)
    if (code === "LAYOUT_CHANGED") return errorCopyInfo(copy.errors.layoutChanged, code)
    if (code === "ACCOUNT_MISMATCH") return errorCopyInfo(copy.errors.accountMismatch, code)
    if (code === "PAGE_LIMIT") return errorCopyInfo(copy.errors.limitExceeded, code)
    if (code === "PAGE_UNAVAILABLE") {
      return errorCopyInfo(
        {
          reason: error.message || copy.errors.pageUnavailable.reason,
          nextStep: copy.errors.pageUnavailable.nextStep,
        },
        code,
      )
    }
    if (isOjErrorCode(code)) {
      return errorCopyInfo(copy.errors.pageUnavailable, code)
    }
    return errorCopyInfo(
      {
        reason: error.message || toUserMessage(error),
        nextStep: copy.errors.unknown.nextStep,
      },
      code,
    )
  }
  return errorCopyInfo(copy.errors.unknown, "UNKNOWN")
}

// 自动同步的间隔/节流/触发时机在 autosync.ts（与 DOM、网络解耦，便于假时钟单测）。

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
    const next: SyncProgress = { ...progress, ...patch }
    // 只有 error/cooldown 才带下一步；进入其它阶段时清掉旧错误的 nextStep，避免残留。
    if (
      patch.phase !== undefined &&
      patch.phase !== "error" &&
      patch.phase !== "cooldown" &&
      patch.nextStep === undefined
    ) {
      delete next.nextStep
    }
    progress = next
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
      throw new SyncRunError("CANCELLED", copy.errors.cancelled.reason)
    }
    if (options.shouldPause?.()) {
      throw new SyncRunError("PAUSED", copy.sync.paused(currentPage))
    }
  }

  const continuation = (): SyncContinuation => {
    if (!session) throw new SyncRunError("NO_SESSION", copy.errors.noSession.reason)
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
      emit({ phase: "starting", message: copy.sync.counting })
      const remoteCount = await source.remoteCount()
      const pages = plannedPages(remoteCount, perPage)
      totalPages = pages
      emit({ phase: "starting", message: copy.sync.creating, totalPages })
      const started = await options.client.createSyncSession({
        token: options.token,
        platform,
        requestId: options.requestId,
        perPage,
        remoteCount,
        account: options.account,
      })
      // 旧 request_id 命中的会话已是终态：token 已空/失效，不能拿去提交页，也不把它当最终错误展示。
      const sessionStatus = started.session.status
      if (sessionStatus !== undefined && sessionStatus !== "ACTIVE") {
        throw new SyncRunError("SYNC_SESSION_ENDED", copy.sync.restartingSession)
      }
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
        message: started.replayed ? copy.sync.replayed(currentPage) : copy.sync.starting,
      })
    } else {
      emit({
        phase: "syncing",
        sessionId: session.sessionId,
        nextPage: currentPage,
        totalPages,
        restarts,
        message: copy.sync.resuming(currentPage),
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
          message: copy.sync.waiting(Math.ceil(waitMs / 1000), currentPage),
        })
        await sleep(waitMs)
        interruption()
      }

      emit({
        phase: "syncing",
        nextPage: currentPage,
        message: copy.sync.reading(currentPage),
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
          message: copy.sync.completed(state.pages_received, state.records_received),
        })
        return { status: "completed", state, progress: finalProgress }
      }

      const nextExpected = receipt.next_expected_page ?? currentPage + 1
      if (nextExpected === 1 && currentPage > 1) {
        restarts += 1
        if (restarts > PLUGIN_MAX_SYNC_RESTARTS) {
          throw new SyncRunError("RESTART_EXCEEDED", copy.errors.restartExceeded.reason)
        }
        // 远端内容已变：丢掉已缓存/在途页，第 1 页必须重新抓（不拿旧内容重扫）。
        source.reset?.()
        currentPage = 1
        emit({
          phase: "restarting",
          restarts,
          nextPage: 1,
          message: copy.sync.restarting(restarts, PLUGIN_MAX_SYNC_RESTARTS),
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
        message: copy.sync.uploaded(progress.pagesReceived, currentPage),
      })
    }
  } catch (error) {
    // 会话终态/失效交由调用方清理旧 request_id 并用新 id 重开一次，不把面板钉在最终错误态。
    if (error instanceof SyncRunError && error.code === "SYNC_SESSION_ENDED") throw error
    if (isSessionInvalidError(error)) throw error
    if (error instanceof SyncRunError && error.code === "PAUSED") {
      const paused = emit({
        phase: "paused",
        nextPage: currentPage,
        sessionId: session?.sessionId,
        message: copy.sync.paused(currentPage),
      })
      return { status: "paused", continuation: continuation(), progress: paused }
    }
    if (error instanceof SyncRunError && error.code === "CANCELLED") {
      emit({
        phase: "paused",
        nextPage: currentPage,
        sessionId: session?.sessionId,
        message: copy.sync.cancelled,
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
      message: info.reason,
      nextStep: info.nextStep,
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
