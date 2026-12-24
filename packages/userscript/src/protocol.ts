// =============================================================================
// packages/userscript/src/protocol.ts — 油猴插件协议层（纯 HTTP 客户端）
//
// 唯一契约来源（改这里之前先对一遍）：
//   · 后端 OpenAPI：juxfe-algo-backend/api/openapi/public.yaml（/api/plugin/*）
//   · 前端生成类型：juxfe-algo-frontend/src/api/gen/types.ts（Plugin* 段）
//   · 业务规格：《接口怎么走》（授权）（同步）
//
// 本文件只做三件事：拼 URL 与 Header、发请求、把 HTTP 错误转成中文可读错误。
// 不含 UI、GM_* 存储、Cookie 或页面抓取逻辑（都在下一块）。
//
// 红线（《数据从哪里来》）：
//   1. /api/plugin/* 是公开接口：**不读 Cookie**。这里一律 credentials: "omit"，
//      并且从不写 document.cookie。
//   2. claim_code / plugin_code / device token 明文只在内存里传递：本层不写
//      localStorage、不写 Cookie、不打 console（落盘只由下一块的 GM_setValue 负责）。
//   3. 会话 token（30 分钟 TTL）只放内存，不进任何持久化。
// =============================================================================

import { PLUGIN_LIMITS, PLUGIN_PLATFORMS } from "../../oj-protocol/src"
import type { PluginPlatform } from "../../oj-protocol/src"

export { PLUGIN_PLATFORMS }
export type { PluginPlatform }

/** 插件协议版本（整数，最低 1）；每个请求都必须带 X-Plugin-Protocol-Version。 */
export const PLUGIN_PROTOCOL_VERSION = 1

/** 公开接口路径：与 public.yaml 逐字一致，只拼在调用方注入的 baseUrl 后面。 */
export const PLUGIN_ENDPOINTS = {
  /** POST：claim_code → 一次性 plugin_code（公开，不读 Cookie）。 */
  claims: "/api/plugin/claims",
  /** POST：plugin_code + PKCE verifier → device token（90 天）。 */
  tokens: "/api/plugin/tokens",
  /** POST：创建/恢复同步会话（201 新建 / 200 重放）。 */
  syncSessions: "/api/plugin/sync-sessions",
  /** GET：同步会话状态（可与 pages 端点并用同一 session token）。 */
  syncSession: (sessionId: string): string =>
    "/api/plugin/sync-sessions/" + encodeURIComponent(sessionId),
  /** POST：上报一页同步数据。 */
  syncSessionPages: (sessionId: string): string =>
    "/api/plugin/sync-sessions/" + encodeURIComponent(sessionId) + "/pages",
} as const

/** 三个协议头（拼写与 public.yaml 的参数组件一致）。 */
export const PLUGIN_HEADERS = {
  /** 整数协议版本，必带。低于服务端最低版本 → 426 UPGRADE_REQUIRED。 */
  protocolVersion: "X-Plugin-Protocol-Version",
  /** device token（90 天）：创建/恢复同步会话时带。 */
  deviceToken: "X-Plugin-Token",
  /** 同步会话 token（30 分钟 TTL）：pages / status 时带。 */
  sessionToken: "X-Plugin-Session-Token",
} as const

/** 服务端在会话重启次数超限时返回的 409 业务码（W3d 同步状态机）。 */
export const PLUGIN_SYNC_RESTART_EXCEEDED_CODE = "SYNC_RESTART_EXCEEDED"

/** 单会话允许的最大页数重启次数（《数据从哪里来》：restart ≤3）。 */
export const PLUGIN_MAX_SYNC_RESTARTS = 3

/** 单页 records 上限（public.yaml 的 maxItems，也是 QOJ 的 per_page 上限）。 */
export const PLUGIN_MAX_RECORDS_PER_PAGE = 100

/** 按平台的 per_page 上限（由共享协议配额派生；洛谷 ≤20；QOJ/AtCoder ≤100，见 public.yaml）。 */
export const PLUGIN_PER_PAGE_LIMITS: Readonly<Record<PluginPlatform, number>> = {
  LUOGU: PLUGIN_LIMITS.LUOGU.perPage,
  QOJ: PLUGIN_LIMITS.QOJ.perPage,
  ATCODER: PLUGIN_LIMITS.ATCODER.perPage,
}

/** 判题结果（ojdata.submissions.verdict CHECK）。 */
export type PluginVerdict =
  | "AC"
  | "WRONG_ANSWER"
  | "TIME_LIMIT_EXCEEDED"
  | "MEMORY_LIMIT_EXCEEDED"
  | "RUNTIME_ERROR"
  | "COMPILE_ERROR"
  | "OUTPUT_LIMIT_EXCEEDED"
  | "PRESENTATION_ERROR"
  | "UNKNOWN"

/** 同步会话状态（运行态，不落 oj schema 的 CHECK）。 */
export type PluginSyncSessionStatus = "ACTIVE" | "DONE" | "TERMINATED"

/** 单条提交记录（插件上报的最小字段集；服务端不补合成行）。 */
export interface PluginSyncRecord {
  external_submit_id: string
  problem_key: string
  problem_name?: string
  verdict: PluginVerdict
  language?: string
  /** ISO-8601 date-time；digest 用 Date.parse 后的毫秒数参与。 */
  submitted_at: string
  /** 平台比赛号；空串表示非比赛提交。 */
  contest_id?: string
  /** 该记录是否使题目首次通过（服务端仍按 problem_key 去重）。 */
  solved?: boolean
}

/** POST /api/plugin/claims 的响应：一次性 code，不得持久化。 */
export interface PluginClaimResponse {
  plugin_code: string
  challenge_method?: "S256"
  expires_at: string
}

/** POST /api/plugin/tokens 的响应：device token 明文只在本次出现。 */
export interface PluginTokenResponse {
  token: string
  expires_at: string
  scope: string
  risk_version?: string
}

/** 会话硬上限（按平台：洛谷 500 页/10000 条；QOJ 200 页/20000 条；AtCoder 2000 页/200000 条）。 */
export interface PluginSyncLimits {
  max_pages: number
  max_records: number
  per_page: number
}

/** POST /api/plugin/sync-sessions 的响应体。 */
export interface PluginSyncSession {
  session_id: string
  /** 会话 token；DONE/TERMINATED 的终态重放不再下发（空串）。 */
  session_token: string
  expected_page: number
  page_delay_seconds: number
  expires_at: string
  limits: PluginSyncLimits
  /** 会话状态；旧服务端不返回，缺省按 ACTIVE 处理（兼容旧后端）。 */
  status?: PluginSyncSessionStatus
}

/** GET /api/plugin/sync-sessions/{id} 的响应体。 */
export interface PluginSyncSessionState {
  session_id: string
  platform: PluginPlatform
  status: PluginSyncSessionStatus
  pages_received: number
  records_received: number
  expected_page: number
  completed: boolean
  checkpoint?: string | null
  expires_at: string
  last_error?: string | null
}

/** POST /api/plugin/sync-sessions/{id}/pages 的响应体（重复页幂等）。 */
export interface PluginSyncPageReceipt {
  page: number
  accepted: number
  duplicated: boolean
  completed: boolean
  next_expected_page?: number
  checkpoint?: string | null
}

/** 创建/恢复同步会话的结果：201=新建，200=同 request_id 重放/断点恢复。 */
export interface PluginSyncSessionResult {
  session: PluginSyncSession
  /** true 表示服务端复用了已有会话（HTTP 200），不是新建。 */
  replayed: boolean
  /** 201 响应头 Location 的会话状态地址（供排障；调用方一般用 session_id 拼）。 */
  location?: string
}

/** 分页 digest 的字段分隔符（U+001F，Unit Separator）。 */
export const DIGEST_FIELD_SEPARATOR = "\u001f"

/** 分页 digest 的记录分隔符（U+001E，Record Separator）。 */
export const DIGEST_RECORD_SEPARATOR = "\u001e"

/** RFC 9457 problem+json 的错误体里本层关心的字段。 */
export interface PluginProblem {
  type?: string
  title?: string
  status?: number
  detail?: string
  instance?: string
  code?: string
  trace_id?: string
  metadata?: Record<string, unknown>
}

/** 错误分类：UI 据此决定引导（重新授权 / 升级插件 / 冷却等待 / 终止同步）。 */
export type PluginErrorKind =
  | "invalid-input"
  | "network"
  | "timeout"
  | "bad-request"
  | "unauthorized"
  | "not-found"
  | "conflict"
  | "unprocessable"
  | "upgrade-required"
  | "rate-limited"
  | "server"
  | "protocol"
  | "unknown"

/** 协议层统一错误：message 一律是可展示的中文。 */
export interface PluginApiErrorInit {
  kind: PluginErrorKind
  /** 中文可读文案（UI 直接展示）。 */
  message: string
  status?: number
  /** 服务端 problem.code（UPPER_SNAKE），用于分支判断。 */
  code?: string
  /** 服务端 problem.detail 原文。 */
  detail?: string
  traceId?: string
  /** 429 的 Retry-After 秒数。 */
  retryAfterSeconds?: number
  /** 原始异常（网络错误等），仅用于排障。 */
  reason?: unknown
}

/** 协议层错误。调用方按 kind / code 分支，不要把 message 当机器码解析。 */
export class PluginApiError extends Error {
  readonly kind: PluginErrorKind
  readonly status?: number
  readonly code?: string
  readonly detail?: string
  readonly traceId?: string
  readonly retryAfterSeconds?: number
  readonly reason?: unknown

  constructor(init: PluginApiErrorInit) {
    super(init.message)
    this.name = "PluginApiError"
    this.kind = init.kind
    this.status = init.status
    this.code = init.code
    this.detail = init.detail
    this.traceId = init.traceId
    this.retryAfterSeconds = init.retryAfterSeconds
    this.reason = init.reason
  }
}

/** 判断是否为 409 + SYNC_RESTART_EXCEEDED：必须终止同步并提示稍后再试。 */
export function isSyncRestartExceeded(error: unknown): boolean {
  return (
    error instanceof PluginApiError &&
    error.status === 409 &&
    error.code === PLUGIN_SYNC_RESTART_EXCEEDED_CODE
  )
}

/** 任意异常 → 中文可读文案（UI 兜底用）。 */
export function toUserMessage(error: unknown): string {
  if (error instanceof PluginApiError) return error.message
  if (error instanceof Error && error.message) return error.message
  return "发生未知错误，请稍后重试。"
}

/** fetch 注入点（下一块的 GM_xmlhttpRequest 适配器实现同一签名）。 */
export type PluginFetch = (url: string, init: RequestInit) => Promise<Response>

/** 客户端选项。 */
export interface PluginClientOptions {
  /** API 基址，如 https://example.org（末尾斜杠会被去掉；不要带路径）。 */
  baseUrl: string
  /** 协议版本，默认 PLUGIN_PROTOCOL_VERSION；测试/灰度可覆盖。 */
  protocolVersion?: number
  /** 自定义 fetch（默认取 globalThis.fetch；GM 环境由下一块注入）。 */
  fetchImpl?: PluginFetch
  /** 单请求超时，默认 15000ms。 */
  timeoutMs?: number
  /** 请求体 client_kind，默认 "userscript"。 */
  clientKind?: string
  /** 请求体 client_version，默认取调用方传入（入口通常用 package.json 版本）。 */
  clientVersion?: string
  /** 请求体 risk_version；不传则不下发（由授权页确认的口径为准）。 */
  riskVersion?: string
}

/** POST /api/plugin/claims 入参。 */
export interface PluginClaimInput {
  /** 授权页显示的一次性领取码（16..128）。 */
  claimCode: string
}

/** POST /api/plugin/tokens 入参。 */
export interface PluginTokenExchangeInput {
  /** 上一步拿到的一次性 plugin_code（≤256）。 */
  code: string
  /** PKCE verifier（43..128 字符 base64url）。 */
  codeVerifier: string
  /** 覆盖客户端级的 risk_version（可选）。 */
  riskVersion?: string
}

/** POST /api/plugin/sync-sessions 入参。 */
export interface PluginCreateSyncSessionInput {
  /** device token（90 天）。 */
  token: string
  platform: PluginPlatform
  /** 客户端请求 id（8..64），同 id 重放返回同一会话。 */
  requestId: string
  /** 每页条数（洛谷 ≤20；QOJ/AtCoder ≤100）。 */
  perPage: number
  /** 远端报告的总条数（服务端据此算总页数并硬校验）。 */
  remoteCount: number
  /** 本次同步发现并使用的 OJ 账号标识（旧插件可省略；缺省或空串不清空已记录值）。 */
  account?: string
}

/** POST /api/plugin/sync-sessions/{id}/pages 入参。 */
export interface PluginSubmitPageInput {
  /** 同步会话 token（30 分钟 TTL）。 */
  sessionToken: string
  sessionId: string
  /** 页码，1-based。 */
  page: number
  records: readonly PluginSyncRecord[]
  /** 是否还有下一页（远端语义）。 */
  hasNext: boolean
  /** 客户端断点（不透明字符串，≤128）。 */
  checkpoint?: string | null
  /**
   * 本页 digest（64 位小写 hex）。不传时由 computePageDigest 按固定口径计算；
   * 传了则只做格式校验（重扫/重放场景需要复用同一 digest）。
   */
  digest?: string
}

/** GET /api/plugin/sync-sessions/{id} 入参。 */
export interface PluginSyncSessionLocator {
  sessionToken: string
  sessionId: string
}

/**
 * 协议客户端。
 *
 * 同步语义（客户端流程在下一块实现，这里只提供原子调用，规则先记在类型旁边）：
 *   1. POST sync-sessions（X-Plugin-Token）新建=201、同 request_id 重放/断点恢复=200；
 *      expected_page 就是断点续传的起始页。
 *   2. 分页从 1 开始（1-based）。每页 POST 之后按 receipt.next_expected_page 继续；
 *      收到 completed=true 即本次同步完成。
 *   3. 若 receipt.next_expected_page === 1 且本次 page > 1：服务端判定页面内容已变化，
 *      客户端必须从第 1 页重扫（最多 3 次重启，PLUGIN_MAX_SYNC_RESTARTS）。
 *   4. 收到 409 + code=SYNC_RESTART_EXCEEDED：立即终止，提示用户稍后再试，**不自动重试**。
 *   5. 同一平台 start 有 5 分钟冷却（409）；冷却中提示「稍后再试」，不要自动狂点。
 *   6. 触发平台风控/人机验证时同样不自动重试，需学生先在平台手动完成验证（《数据从哪里来》）。
 *   7. 会话 30 分钟 TTL；中断后重新点同步，从服务端返回的 expected_page 继续。
 */
export interface PluginClient {
  readonly baseUrl: string
  readonly protocolVersion: number
  /** 领取一次性 plugin_code（不读 Cookie）。 */
  claim(input: PluginClaimInput): Promise<PluginClaimResponse>
  /** PKCE 换 device token（90 天，明文只出现一次）。 */
  exchangeToken(input: PluginTokenExchangeInput): Promise<PluginTokenResponse>
  /** 创建/恢复同步会话（201 新建 / 200 重放）。 */
  createSyncSession(input: PluginCreateSyncSessionInput): Promise<PluginSyncSessionResult>
  /** 上报一页同步数据（重复页幂等，返回 duplicated=true）。 */
  submitPage(input: PluginSubmitPageInput): Promise<PluginSyncPageReceipt>
  /** 查询会话进度（完成后可幂等读取）。 */
  getSyncSession(input: PluginSyncSessionLocator): Promise<PluginSyncSessionState>
}

const DEFAULT_TIMEOUT_MS = 15_000
const DEFAULT_CLIENT_KIND = "userscript"
const MAX_CLAIM_CODE_LENGTH = 128
const MIN_CLAIM_CODE_LENGTH = 16
const MIN_CODE_VERIFIER_LENGTH = 43
const MAX_CODE_VERIFIER_LENGTH = 128
const MAX_CODE_LENGTH = 256
const MIN_REQUEST_ID_LENGTH = 8
const MAX_REQUEST_ID_LENGTH = 64
const MAX_REMOTE_COUNT = 10_000_000
const DIGEST_HEX_PATTERN = /^[0-9a-f]{64}$/

function invalidInput(context: string, detail: string): PluginApiError {
  return new PluginApiError({ kind: "invalid-input", message: context + "失败：" + detail })
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function requireString(record: Record<string, unknown>, field: string, context: string): string {
  const value = record[field]
  if (typeof value !== "string" || value === "") {
    throw new PluginApiError({
      kind: "protocol",
      message: context + "失败：服务端响应缺少字段 " + field + "。",
    })
  }
  return value
}

function requireNumber(record: Record<string, unknown>, field: string, context: string): number {
  const value = record[field]
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new PluginApiError({
      kind: "protocol",
      message: context + "失败：服务端响应字段 " + field + " 不是数字。",
    })
  }
  return value
}

function requireBoolean(record: Record<string, unknown>, field: string, context: string): boolean {
  const value = record[field]
  if (typeof value !== "boolean") {
    throw new PluginApiError({
      kind: "protocol",
      message: context + "失败：服务端响应字段 " + field + " 不是布尔值。",
    })
  }
  return value
}

function optionalString(record: Record<string, unknown>, field: string): string | undefined {
  const value = record[field]
  return typeof value === "string" && value !== "" ? value : undefined
}

function optionalNullableString(
  record: Record<string, unknown>,
  field: string,
): string | null | undefined {
  const value = record[field]
  if (value === null) return null
  return typeof value === "string" ? value : undefined
}

function asRecord(value: unknown, context: string): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new PluginApiError({
      kind: "protocol",
      message: context + "失败：服务端响应不是 JSON 对象。",
    })
  }
  return value
}

function trimToLength(
  value: string,
  min: number,
  max: number,
  context: string,
  label: string,
): string {
  const trimmed = value.trim()
  if (trimmed.length < min || trimmed.length > max) {
    throw invalidInput(context, label + "长度应为 " + min + "~" + max + " 个字符。")
  }
  return trimmed
}

function normalizeBaseUrl(raw: string): string {
  const context = "初始化插件客户端"
  if (typeof raw !== "string" || raw.trim() === "") {
    throw invalidInput(context, "API 基址为空（应形如 https://example.org）。")
  }
  const base = raw.trim().replace(/\/+$/, "")
  if (!/^https?:\/\//i.test(base)) {
    throw invalidInput(context, "API 基址必须以 http:// 或 https:// 开头。")
  }
  return base
}

function normalizeProtocolVersionInput(raw: number | undefined): number {
  if (raw === undefined) return PLUGIN_PROTOCOL_VERSION
  if (!Number.isInteger(raw) || raw < 1) {
    throw invalidInput("初始化插件客户端", "协议版本必须是 ≥1 的整数。")
  }
  return raw
}

function normalizeTimeout(raw: number | undefined): number {
  if (raw === undefined) return DEFAULT_TIMEOUT_MS
  if (!Number.isInteger(raw) || raw <= 0) {
    throw invalidInput("初始化插件客户端", "请求超时必须是正整数毫秒。")
  }
  return raw
}

function normalizePlatform(value: PluginPlatform): PluginPlatform {
  if (!PLUGIN_PLATFORMS.includes(value)) {
    throw invalidInput("创建同步会话", "平台只能是 LUOGU、QOJ 或 ATCODER。")
  }
  return value
}

function normalizeDigest(value: string): string {
  const digest = value.trim().toLowerCase()
  if (!DIGEST_HEX_PATTERN.test(digest)) {
    throw invalidInput("上报同步分页", "分页摘要必须是 64 位小写十六进制 SHA-256。")
  }
  return digest
}

function parseRetryAfter(response: Response): number | undefined {
  const raw = response.headers.get("Retry-After")
  if (!raw) return undefined
  const trimmed = raw.trim()
  const seconds = Number.parseInt(trimmed, 10)
  if (Number.isInteger(seconds) && seconds >= 0) return seconds
  const at = Date.parse(trimmed)
  if (Number.isFinite(at)) return Math.max(0, Math.ceil((at - Date.now()) / 1000))
  return undefined
}

function readProblem(value: unknown): PluginProblem | undefined {
  if (!isRecord(value)) return undefined
  const problem: PluginProblem = {}
  if (typeof value.type === "string") problem.type = value.type
  if (typeof value.title === "string") problem.title = value.title
  if (typeof value.status === "number") problem.status = value.status
  if (typeof value.detail === "string") problem.detail = value.detail
  if (typeof value.instance === "string") problem.instance = value.instance
  if (typeof value.code === "string") problem.code = value.code
  if (typeof value.trace_id === "string") problem.trace_id = value.trace_id
  if (isRecord(value.metadata)) problem.metadata = value.metadata
  return Object.keys(problem).length > 0 ? problem : undefined
}

function kindForStatus(status: number): PluginErrorKind {
  if (status === 400) return "bad-request"
  if (status === 401) return "unauthorized"
  if (status === 404) return "not-found"
  if (status === 409) return "conflict"
  if (status === 422) return "unprocessable"
  if (status === 426) return "upgrade-required"
  if (status === 429) return "rate-limited"
  if (status >= 500) return "server"
  return "unknown"
}

/** 无 detail 时的中文兜底文案（仍是用户能看懂的话，不暴露内部信息）。 */
function fallbackStatusText(status: number): string {
  switch (status) {
    case 400:
      return "请求参数不符合服务端要求。"
    case 401:
      return "插件凭据无效或已撤销，请回网页重新授权。"
    case 403:
      return "没有权限执行该操作。"
    case 404:
      return "同步会话不存在或已过期，请重新发起同步。"
    case 409:
      return "当前状态不允许该操作，请稍后再试或重新发起同步。"
    case 413:
      return "上报内容过大。"
    case 415:
      return "请求格式不被支持。"
    case 422:
      return "请求内容未通过服务端校验，请重试或重新授权。"
    case 426:
      return "插件协议版本过旧，请升级插件到最新版本后重试。"
    case 429:
      return "请求过于频繁，请稍后再试。"
    case 500:
      return "服务器内部错误，请稍后再试。"
    case 502:
    case 503:
    case 504:
      return "服务器暂时不可用，请稍后再试。"
    default:
      return "服务端返回了未预期的状态码（HTTP " + status + "）。"
  }
}

function buildHttpErrorMessage(input: {
  context: string
  status: number
  problem?: PluginProblem
  retryAfterSeconds?: number
}): string {
  const prefix = input.context + "失败"
  const detail = input.problem?.detail?.trim()
  if (input.problem?.code === PLUGIN_SYNC_RESTART_EXCEEDED_CODE) {
    return (
      prefix + "：同步重启次数已达上限（最多 " + PLUGIN_MAX_SYNC_RESTARTS + " 次），请稍后再试。"
    )
  }
  if (input.status === 429) {
    const base = detail || fallbackStatusText(429)
    if (input.retryAfterSeconds !== undefined) {
      return prefix + "：" + base + "（请在 " + input.retryAfterSeconds + " 秒后重试）"
    }
    return prefix + "：" + base
  }
  return prefix + "：" + (detail || fallbackStatusText(input.status))
}

type ParsedBody = { kind: "json"; value: unknown } | { kind: "empty" } | { kind: "invalid" }

async function readBody(response: Response): Promise<ParsedBody> {
  let text: string
  try {
    text = await response.text()
  } catch {
    return { kind: "invalid" }
  }
  if (text.trim() === "") return { kind: "empty" }
  try {
    return { kind: "json", value: JSON.parse(text) }
  } catch {
    return { kind: "invalid" }
  }
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  )
}

interface RequestPlan {
  method: "GET" | "POST"
  path: string
  /** 中文动作名，用于错误文案前缀，如「领取授权码」。 */
  context: string
  body?: unknown
  headers?: Readonly<Record<string, string>>
  okStatuses: readonly number[]
}

interface RequestOutcome {
  status: number
  body: unknown
  response: Response
}

interface ClientRuntime {
  baseUrl: string
  protocolVersion: number
  timeoutMs: number
  fetchImpl: PluginFetch
}

async function send(runtime: ClientRuntime, plan: RequestPlan): Promise<RequestOutcome> {
  const url = runtime.baseUrl + plan.path
  const headers: Record<string, string> = {
    Accept: "application/json",
    [PLUGIN_HEADERS.protocolVersion]: String(runtime.protocolVersion),
  }
  if (plan.headers) {
    for (const [name, value] of Object.entries(plan.headers)) headers[name] = value
  }
  let body: string | undefined
  if (plan.body !== undefined) {
    headers["Content-Type"] = "application/json"
    body = JSON.stringify(plan.body)
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), runtime.timeoutMs)
  let response: Response
  try {
    response = await runtime.fetchImpl(url, {
      method: plan.method,
      headers,
      body,
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
    })
  } catch (error) {
    if (isAbortError(error)) {
      throw new PluginApiError({
        kind: "timeout",
        message:
          plan.context +
          "失败：请求超时（" +
          Math.round(runtime.timeoutMs / 1000) +
          " 秒），请检查网络后重试。",
        reason: error,
      })
    }
    throw new PluginApiError({
      kind: "network",
      message: plan.context + "失败：无法连接 JUFE Algo 服务器（网络异常或被浏览器拦截）。",
      reason: error,
    })
  } finally {
    clearTimeout(timer)
  }

  const parsed = await readBody(response)
  if (!plan.okStatuses.includes(response.status)) {
    const problem = parsed.kind === "json" ? readProblem(parsed.value) : undefined
    const retryAfterSeconds = parseRetryAfter(response)
    throw new PluginApiError({
      kind: kindForStatus(response.status),
      message: buildHttpErrorMessage({
        context: plan.context,
        status: response.status,
        problem,
        retryAfterSeconds,
      }),
      status: response.status,
      code: problem?.code,
      detail: problem?.detail,
      traceId: problem?.trace_id ?? response.headers.get("X-Request-ID") ?? undefined,
      retryAfterSeconds,
    })
  }
  if (parsed.kind !== "json") {
    throw new PluginApiError({
      kind: "protocol",
      message: plan.context + "失败：服务端响应不是合法 JSON。",
      status: response.status,
    })
  }
  return { status: response.status, body: parsed.value, response }
}

function toClaimResponse(body: unknown, context: string): PluginClaimResponse {
  const record = asRecord(body, context)
  const response: PluginClaimResponse = {
    plugin_code: requireString(record, "plugin_code", context),
    expires_at: requireString(record, "expires_at", context),
  }
  const challengeMethod = optionalString(record, "challenge_method")
  if (challengeMethod === "S256") response.challenge_method = "S256"
  return response
}

function toTokenResponse(body: unknown, context: string): PluginTokenResponse {
  const record = asRecord(body, context)
  const response: PluginTokenResponse = {
    token: requireString(record, "token", context),
    expires_at: requireString(record, "expires_at", context),
    scope: requireString(record, "scope", context),
  }
  const riskVersion = optionalString(record, "risk_version")
  if (riskVersion !== undefined) response.risk_version = riskVersion
  return response
}

function toSyncLimits(value: unknown, context: string): PluginSyncLimits {
  const record = asRecord(value, context)
  return {
    max_pages: requireNumber(record, "max_pages", context),
    max_records: requireNumber(record, "max_records", context),
    per_page: requireNumber(record, "per_page", context),
  }
}

const SYNC_SESSION_STATUSES: readonly PluginSyncSessionStatus[] = ["ACTIVE", "DONE", "TERMINATED"]

function toSyncSession(body: unknown, context: string): PluginSyncSession {
  const record = asRecord(body, context)
  const rawStatus = record.status
  const status =
    typeof rawStatus === "string" &&
    (SYNC_SESSION_STATUSES as readonly string[]).includes(rawStatus)
      ? (rawStatus as PluginSyncSessionStatus)
      : undefined
  const rawToken = record.session_token
  const sessionToken = typeof rawToken === "string" ? rawToken : ""
  // 终态重放不再续期、不下发 token；只有 ACTIVE/未标注（旧后端）才要求非空 token。
  if ((status === undefined || status === "ACTIVE") && sessionToken === "") {
    requireString(record, "session_token", context)
  }
  const session: PluginSyncSession = {
    session_id: requireString(record, "session_id", context),
    session_token: sessionToken,
    expected_page: requireNumber(record, "expected_page", context),
    page_delay_seconds: requireNumber(record, "page_delay_seconds", context),
    expires_at: requireString(record, "expires_at", context),
    limits: toSyncLimits(record.limits, context),
  }
  if (status !== undefined) session.status = status
  return session
}

function toPageReceipt(body: unknown, context: string): PluginSyncPageReceipt {
  const record = asRecord(body, context)
  const receipt: PluginSyncPageReceipt = {
    page: requireNumber(record, "page", context),
    accepted: requireNumber(record, "accepted", context),
    duplicated: requireBoolean(record, "duplicated", context),
    completed: requireBoolean(record, "completed", context),
  }
  const nextExpectedPage = record.next_expected_page
  if (typeof nextExpectedPage === "number" && Number.isFinite(nextExpectedPage)) {
    receipt.next_expected_page = nextExpectedPage
  }
  const checkpoint = optionalNullableString(record, "checkpoint")
  if (checkpoint !== undefined) receipt.checkpoint = checkpoint
  return receipt
}

function toSessionState(body: unknown, context: string): PluginSyncSessionState {
  const record = asRecord(body, context)
  const state: PluginSyncSessionState = {
    session_id: requireString(record, "session_id", context),
    platform: requireString(record, "platform", context) as PluginPlatform,
    status: requireString(record, "status", context) as PluginSyncSessionStatus,
    pages_received: requireNumber(record, "pages_received", context),
    records_received: requireNumber(record, "records_received", context),
    expected_page: requireNumber(record, "expected_page", context),
    completed: requireBoolean(record, "completed", context),
    expires_at: requireString(record, "expires_at", context),
  }
  const checkpoint = optionalNullableString(record, "checkpoint")
  if (checkpoint !== undefined) state.checkpoint = checkpoint
  const lastError = optionalNullableString(record, "last_error")
  if (lastError !== undefined) state.last_error = lastError
  return state
}

/**
 * 计算一页 records 的 digest（服务端会逐字节复核；不一致会触发重扫/422）。
 *
 * 固定口径（与后端契约逐字节一致，顺序与分隔符都不能改）：
 *   · 按 records 顺序，每条记录拼
 *       external_submit_id + U+001F + problem_key + U+001F + verdict + U+001F + String(Date.parse(submitted_at))
 *   · 记录之间用 U+001E 连接，**最后不加分隔符**
 *   · 可选字段（problem_name / language / contest_id / solved）不参与
 *   · 输出小写 hex SHA-256（64 字符）
 */
export async function computePageDigest(records: readonly PluginSyncRecord[]): Promise<string> {
  const canonical = records
    .map((record, index) => {
      const submittedMs = Date.parse(record.submitted_at)
      if (!Number.isFinite(submittedMs)) {
        throw invalidInput(
          "计算分页摘要",
          "第 " + (index + 1) + " 条记录的 submitted_at 不是合法时间（应为 ISO-8601）。",
        )
      }
      return (
        record.external_submit_id +
        DIGEST_FIELD_SEPARATOR +
        record.problem_key +
        DIGEST_FIELD_SEPARATOR +
        record.verdict +
        DIGEST_FIELD_SEPARATOR +
        String(submittedMs)
      )
    })
    .join(DIGEST_RECORD_SEPARATOR)
  return sha256Hex(canonical)
}

async function sha256Hex(input: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw invalidInput(
      "计算分页摘要",
      "当前环境不支持 WebCrypto（crypto.subtle），无法计算 SHA-256；请升级浏览器。",
    )
  }
  const bytes = new TextEncoder().encode(input)
  const buffer = await subtle.digest("SHA-256", bytes)
  const view = new Uint8Array(buffer)
  let hex = ""
  for (const byte of view) hex += byte.toString(16).padStart(2, "0")
  return hex
}

/** 生成同步请求 id（32 位小写 hex，满足 8..64 的长度约束）。 */
export function createRequestId(): string {
  const bytes = new Uint8Array(16)
  const cryptoObject = globalThis.crypto
  if (cryptoObject?.getRandomValues) {
    cryptoObject.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }
  let id = ""
  for (const byte of bytes) id += byte.toString(16).padStart(2, "0")
  return id
}

/**
 * 创建协议客户端。
 *
 * 只接收配置，不发请求；fetch 默认取 globalThis.fetch（GM 环境由下一块注入
 * GM_xmlhttpRequest 适配器），因此本层在 Node / 浏览器 / Tampermonkey 下行为一致。
 */
export function createPluginClient(options: PluginClientOptions): PluginClient {
  const baseUrl = normalizeBaseUrl(options.baseUrl)
  const protocolVersion = normalizeProtocolVersionInput(options.protocolVersion)
  const timeoutMs = normalizeTimeout(options.timeoutMs)
  const clientKind = (options.clientKind ?? DEFAULT_CLIENT_KIND).trim()
  const clientVersion = options.clientVersion?.trim() || undefined
  const riskVersion = options.riskVersion?.trim() || undefined

  const runtime: ClientRuntime = {
    baseUrl,
    protocolVersion,
    timeoutMs,
    fetchImpl: resolveFetch(options.fetchImpl),
  }

  const tokenContext = "换取设备令牌"
  const sessionContext = "创建同步会话"
  const pageContext = "上报同步分页"
  const statusContext = "查询同步会话"

  return {
    baseUrl,
    protocolVersion,

    async claim(input) {
      const context = "领取授权码"
      const claimCode = trimToLength(
        input.claimCode,
        MIN_CLAIM_CODE_LENGTH,
        MAX_CLAIM_CODE_LENGTH,
        context,
        "领取码",
      )
      const outcome = await send(runtime, {
        method: "POST",
        path: PLUGIN_ENDPOINTS.claims,
        context,
        body: { claim_code: claimCode },
        okStatuses: [200],
      })
      return toClaimResponse(outcome.body, context)
    },

    async exchangeToken(input) {
      const code = trimToLength(input.code, 1, MAX_CODE_LENGTH, tokenContext, "一次性 code")
      const codeVerifier = trimToLength(
        input.codeVerifier,
        MIN_CODE_VERIFIER_LENGTH,
        MAX_CODE_VERIFIER_LENGTH,
        tokenContext,
        "PKCE code_verifier",
      )
      const body: Record<string, unknown> = {
        code,
        code_verifier: codeVerifier,
      }
      if (clientKind) body.client_kind = clientKind
      if (clientVersion) body.client_version = clientVersion
      const effectiveRiskVersion = input.riskVersion?.trim() || riskVersion
      if (effectiveRiskVersion) body.risk_version = effectiveRiskVersion

      const outcome = await send(runtime, {
        method: "POST",
        path: PLUGIN_ENDPOINTS.tokens,
        context: tokenContext,
        body,
        okStatuses: [200],
      })
      return toTokenResponse(outcome.body, tokenContext)
    },

    async createSyncSession(input) {
      const token = trimToLength(input.token, 1, 256, sessionContext, "device token")
      const platform = normalizePlatform(input.platform)
      const requestId = trimToLength(
        input.requestId,
        MIN_REQUEST_ID_LENGTH,
        MAX_REQUEST_ID_LENGTH,
        sessionContext,
        "request_id",
      )
      if (!Number.isInteger(input.perPage) || input.perPage < 1) {
        throw invalidInput(sessionContext, "per_page 必须是 ≥1 的整数。")
      }
      const perPageMax = PLUGIN_PER_PAGE_LIMITS[platform]
      if (input.perPage > perPageMax) {
        throw invalidInput(
          sessionContext,
          "平台 " + platform + " 每页最多 " + perPageMax + " 条（当前 " + input.perPage + "）。",
        )
      }
      if (
        !Number.isInteger(input.remoteCount) ||
        input.remoteCount < 0 ||
        input.remoteCount > MAX_REMOTE_COUNT
      ) {
        throw invalidInput(
          sessionContext,
          "remote_count 必须是 0.." + MAX_REMOTE_COUNT + " 的整数。",
        )
      }
      let account: string | undefined
      if (input.account !== undefined && input.account !== null) {
        if (typeof input.account !== "string") {
          throw invalidInput(sessionContext, "account 必须是字符串。")
        }
        const trimmed = input.account.trim()
        if (trimmed.length > 64) {
          throw invalidInput(sessionContext, "account 不能超过 64 个字符。")
        }
        if (trimmed) account = trimmed
      }

      const outcome = await send(runtime, {
        method: "POST",
        path: PLUGIN_ENDPOINTS.syncSessions,
        context: sessionContext,
        headers: { [PLUGIN_HEADERS.deviceToken]: token },
        body: {
          platform,
          request_id: requestId,
          per_page: input.perPage,
          remote_count: input.remoteCount,
          ...(account ? { account } : {}),
        },
        okStatuses: [200, 201],
      })
      const session: PluginSyncSessionResult = {
        session: toSyncSession(outcome.body, sessionContext),
        replayed: outcome.status === 200,
      }
      const location = outcome.response.headers.get("Location")
      if (location) session.location = location
      return session
    },

    async submitPage(input) {
      const sessionToken = trimToLength(input.sessionToken, 1, 256, pageContext, "会话 token")
      const sessionId = trimToLength(input.sessionId, 1, 128, pageContext, "会话 id")
      if (!Number.isInteger(input.page) || input.page < 1) {
        throw invalidInput(pageContext, "页码必须是 ≥1 的整数（1-based）。")
      }
      const records = input.records
      if (!Array.isArray(records) || records.length > PLUGIN_MAX_RECORDS_PER_PAGE) {
        throw invalidInput(
          pageContext,
          "单页 records 不能超过 " + PLUGIN_MAX_RECORDS_PER_PAGE + " 条。",
        )
      }
      if (typeof input.hasNext !== "boolean") {
        throw invalidInput(pageContext, "has_next 必须是布尔值。")
      }
      let checkpoint: string | null | undefined
      if (input.checkpoint !== undefined && input.checkpoint !== null) {
        const trimmed = input.checkpoint.trim()
        if (trimmed.length > 128) {
          throw invalidInput(pageContext, "checkpoint 不能超过 128 个字符。")
        }
        checkpoint = trimmed
      } else {
        checkpoint = input.checkpoint
      }
      const digest = input.digest ? normalizeDigest(input.digest) : await computePageDigest(records)

      const outcome = await send(runtime, {
        method: "POST",
        path: PLUGIN_ENDPOINTS.syncSessionPages(sessionId),
        context: pageContext,
        headers: { [PLUGIN_HEADERS.sessionToken]: sessionToken },
        body: {
          page: input.page,
          records,
          digest,
          has_next: input.hasNext,
          ...(checkpoint !== undefined ? { checkpoint } : {}),
        },
        okStatuses: [200],
      })
      return toPageReceipt(outcome.body, pageContext)
    },

    async getSyncSession(input) {
      const sessionToken = trimToLength(input.sessionToken, 1, 256, statusContext, "会话 token")
      const sessionId = trimToLength(input.sessionId, 1, 128, statusContext, "会话 id")
      const outcome = await send(runtime, {
        method: "GET",
        path: PLUGIN_ENDPOINTS.syncSession(sessionId),
        context: statusContext,
        headers: { [PLUGIN_HEADERS.sessionToken]: sessionToken },
        okStatuses: [200],
      })
      return toSessionState(outcome.body, statusContext)
    },
  }
}

function resolveFetch(impl: PluginFetch | undefined): PluginFetch {
  if (impl) return impl
  const globalFetch = globalThis.fetch
  if (typeof globalFetch !== "function") {
    throw invalidInput(
      "初始化插件客户端",
      "当前环境没有可用的 fetch（下一块的 GM_* 适配层负责注入 fetchImpl）。",
    )
  }
  return (url, init) => globalFetch(url, init)
}
