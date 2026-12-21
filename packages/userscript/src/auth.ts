// =============================================================================
// packages/userscript/src/auth.ts — 授权流程（打开授权页 / postMessage 快路径 / claim 轮询 / PKCE / token 落 GM）
//
// 已落地的授权页契约（juxfe-algo-frontend，W3e-02 P03 /plugin/authorize）：
//   · 页面由脚本 window.open 打开（页面要求 window.opener，否则阻断）；
//   · 用户在页面上选平台并点「发起授权」→ 页面自己生成 PKCE 对，用私有接口
//     POST /api/plugin-authorizations 提交 code_challenge，拿到 authorization_url + claim_code；
//   · 页面把 verifier（type = "jufe-algo:plugin-pkce"）与领取码
//     （type = "jufe-algo:plugin-claim"）通过 postMessage 交给 opener（I-172 修复后两条都发），
//     领取码仍展示给用户用于手工兜底；
//   · 插件用 claim_code 调 POST /api/plugin/claims 领取一次性 code，再用 code + verifier
//     调 POST /api/plugin/tokens 换 device token（《数据从哪里来》）。
//
// 因此本文件的两条通道：
//   主通道 = claim-code（用户粘贴 / UI 输入）→ claims → tokens；
//   快路径 = postMessage 收到 verifier（现网页面）或一次性 code（旧 jufe.sync.authorized）。
// 《数据从哪里来》 明确「不依赖弹窗 postMessage」，所以拿不到 verifier/code 时流程仍能给出可读提示，
// 而不是静默失败。
//
// 红线：claim_code / plugin_code / verifier 都不落存储、不写日志、不进 URL（verifier 只在内存 pending 里）。
// =============================================================================

import type { StoredDeviceToken, TokenStore } from "./gm"
import {
  PluginApiError,
  PLUGIN_MAX_SYNC_RESTARTS,
  toUserMessage,
  type PluginClient,
  type PluginClaimResponse,
  type PluginPlatform,
} from "./protocol"

/** 固定客户端类型（public.yaml：client_kind，如 userscript）。 */
export const PLUGIN_CLIENT_KIND = "userscript"

/** 固定同步范围（《数据从哪里来》 / domain.PluginScope）。 */
export const PLUGIN_SCOPE = "oj.sync"

/** 风险协议版本：授权页 / 后端 domain.PluginRiskVersion / 脚本三处一致；不一致 422 要求重新授权。 */
export const PLUGIN_RISK_VERSION = "2026-12-04-v1"

/** 现网授权页路径（P03）；旧 /plugin/sync/authorize 已作废（《数据从哪里来》）。 */
export const AUTHORIZE_PAGE_PATH = "/plugin/authorize"
export const DEPRECATED_AUTHORIZE_PAGE_PATH = "/plugin/sync/authorize"

/** 现网授权页把 PKCE verifier 交给 opener 的消息类型（W3e-02 pkce.ts / usePluginAuthorizations.ts）。 */
export const AUTHORIZE_MESSAGE_PKCE = "jufe-algo:plugin-pkce"

/**
 * 授权页把一次性领取码交给 opener 的消息类型（W3d-07 / I-172 的快路径）。
 * 《数据从哪里来》：领取仍以 claim 轮询为主通道，收到该消息只是省去手工粘贴。
 */
export const AUTHORIZE_MESSAGE_CLAIM = "jufe-algo:plugin-claim"

/** 旧 v1 授权页回传消息类型（pluginSync.ts；现网页面不再发送，保留兼容）。 */
export const LEGACY_AUTHORIZED_MESSAGE = "jufe.sync.authorized"
export const LEGACY_DENIED_MESSAGE = "jufe.sync.denied"

/** claim-code 轮询（《数据从哪里来》：约 1.5s；网络抖动/限流时兜底重试）。 */
export const CLAIM_POLL_INTERVAL_MS = 1500
export const CLAIM_POLL_MAX_ATTEMPTS = 20

/** 弹窗尺寸（与旧脚本一致，够看授权页与领取码）。 */
export const AUTHORIZE_POPUP_WIDTH = 520
export const AUTHORIZE_POPUP_HEIGHT = 720

/** PKCE 形状（private.yaml：challenge 固定 43 字符 base64url；verifier 43..128）。 */
export const PKCE_CHALLENGE_PATTERN = /^[A-Za-z0-9_-]{43}$/
export const PKCE_VERIFIER_PATTERN = /^[A-Za-z0-9_-]{43,128}$/

/** state 长度（旧授权页契约 16..256；现网页面不使用，仍按契约生成以便兼容）。 */
export const AUTHORIZE_STATE_MIN_LENGTH = 16
export const AUTHORIZE_STATE_MAX_LENGTH = 256

const CLAIM_CODE_MIN_LENGTH = 16
const CLAIM_CODE_MAX_LENGTH = 128

/** base64url（无 padding），与 RFC 7636 / features/oj/pkce.ts 一致。 */
function base64Url(bytes: Uint8Array): string {
  let binary = ""
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function requireCrypto(): Crypto {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.getRandomValues) {
    throw new Error("当前环境缺少 crypto.getRandomValues，无法生成 PKCE 参数")
  }
  return cryptoApi
}

/** 随机 code_verifier（32 字节 → 43 个 base64url 字符）。 */
export function createCodeVerifier(): string {
  const bytes = new Uint8Array(32)
  requireCrypto().getRandomValues(bytes)
  return base64Url(bytes)
}

/** S256 challenge = base64url(SHA-256(verifier))，固定 43 字符。 */
export async function createCodeChallenge(verifier: string): Promise<string> {
  const cryptoApi = globalThis.crypto
  if (!cryptoApi?.subtle) {
    throw new Error("当前环境缺少 crypto.subtle，无法计算 PKCE challenge")
  }
  const digest = await cryptoApi.subtle.digest("SHA-256", new TextEncoder().encode(verifier))
  return base64Url(new Uint8Array(digest))
}

export interface PkcePair {
  verifier: string
  challenge: string
}

/** 一次性生成 PKCE 对；verifier 只留在调用方内存。 */
export async function createPkcePair(): Promise<PkcePair> {
  const verifier = createCodeVerifier()
  const challenge = await createCodeChallenge(verifier)
  return { verifier, challenge }
}

/** 随机 state（32 字符 base64url，满足 16..256）。 */
export function createAuthorizeState(): string {
  const bytes = new Uint8Array(24)
  requireCrypto().getRandomValues(bytes)
  return base64Url(bytes)
}

export interface BuildAuthorizeUrlInput {
  apiOrigin: string
  platform: PluginPlatform
  state: string
  codeChallenge: string
  clientVersion: string
  /** 运行页 origin（洛谷/QOJ/AtCoder），旧授权页用它计算 postMessage targetOrigin。 */
  openerOrigin?: string
}

/**
 * 授权页 URL。
 *
 * 现网页面只读 window.opener、忽略 query；这里按旧契约（pluginSync.ts ）带上
 * state / code_challenge / platform / client_* / scope / origin 作为兼容超集：
 * 页面若将来恢复 query 解析即可直接使用，不会影响当前页面。
 */
export function buildAuthorizeUrl(input: BuildAuthorizeUrlInput): string {
  const base = input.apiOrigin.trim().replace(/\/+$/, "")
  const query = new URLSearchParams({
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
    platform: input.platform,
    client_kind: PLUGIN_CLIENT_KIND,
    client_version: input.clientVersion,
    scope: PLUGIN_SCOPE,
  })
  if (input.openerOrigin) query.set("origin", input.openerOrigin)
  return base + AUTHORIZE_PAGE_PATH + "?" + query.toString()
}

/** 弹窗 features（唯一窗口名由调用方给，避免复用旧弹窗导致 opener 指向旧页面）。 */
export function buildPopupFeatures(
  width = AUTHORIZE_POPUP_WIDTH,
  height = AUTHORIZE_POPUP_HEIGHT,
): string {
  const left = Math.max(0, Math.round((globalThis.screen?.width ?? width * 2) / 2 - width / 2))
  const top = Math.max(0, Math.round((globalThis.screen?.height ?? height * 2) / 2 - height / 2))
  return "popup=yes,width=" + width + ",height=" + height + ",left=" + left + ",top=" + top
}

/** postMessage 事件的最小形状（便于单测注入）。 */
export interface AuthorizeBridgeEventLike {
  origin?: unknown
  data?: unknown
  source?: unknown
}

export type AuthorizeMessageRejectReason =
  "origin_mismatch" | "invalid_payload" | "state_mismatch" | "platform_mismatch"

export type AuthorizeMessageVerdict =
  | { accept: true; kind: "pkce"; platform: PluginPlatform | null; verifier: string }
  | {
      accept: true
      kind: "claim"
      platform: PluginPlatform | null
      claimCode: string
      expiresAt?: string
    }
  | { accept: true; kind: "code"; code: string; state: string }
  | { accept: true; kind: "denied"; code: string; state: string }
  | { accept: false; reason: AuthorizeMessageRejectReason }

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

function normalizePluginPlatformName(value: unknown): PluginPlatform | null {
  if (typeof value !== "string") return null
  const text = value.trim().toUpperCase()
  return text === "LUOGU" || text === "QOJ" || text === "ATCODER" ? (text as PluginPlatform) : null
}

/**
 * 授权页消息判定。
 *
 * 规则（与 pluginSync.ts 的 F7 结论一致）：
 *   · event.origin 必须精确等于脚本配置的 apiOrigin（授权页 = JUFE 站点），不做前缀/通配；
 *   · PKCE 消息（现网页面）：校验 type + verifier 形状；页面不回声 state，故只做平台匹配；
 *   · 旧 code / denied 消息：额外校验 state（state 由脚本随机生成，防串台）；
 *   · event.source 不作硬校验（Tampermonkey 沙箱下可能不等于 popup）。
 */
export function evaluateAuthorizeMessage(input: {
  event: AuthorizeBridgeEventLike | null | undefined
  apiOrigin: string
  expectedState?: string
  expectedPlatform?: PluginPlatform | null
}): AuthorizeMessageVerdict {
  const event = input.event ?? {}
  const expectedOrigin = input.apiOrigin.trim().replace(/\/+$/, "")
  if (typeof event.origin !== "string" || event.origin !== expectedOrigin) {
    return { accept: false, reason: "origin_mismatch" }
  }
  if (!isRecordValue(event.data)) return { accept: false, reason: "invalid_payload" }
  const data = event.data

  if (data.type === AUTHORIZE_MESSAGE_PKCE) {
    const verifier = typeof data.code_verifier === "string" ? data.code_verifier : ""
    if (!PKCE_VERIFIER_PATTERN.test(verifier)) return { accept: false, reason: "invalid_payload" }
    const platform = normalizePluginPlatformName(data.platform)
    if (input.expectedPlatform && platform && platform !== input.expectedPlatform) {
      return { accept: false, reason: "platform_mismatch" }
    }
    return { accept: true, kind: "pkce", platform, verifier }
  }

  if (data.type === AUTHORIZE_MESSAGE_CLAIM) {
    const claimCode = typeof data.claim_code === "string" ? data.claim_code.trim() : ""
    if (!CLAIM_CODE_PATTERN.test(claimCode)) return { accept: false, reason: "invalid_payload" }
    const platform = normalizePluginPlatformName(data.platform)
    if (input.expectedPlatform && platform && platform !== input.expectedPlatform) {
      return { accept: false, reason: "platform_mismatch" }
    }
    const expiresAt = typeof data.expires_at === "string" ? data.expires_at : undefined
    return { accept: true, kind: "claim", platform, claimCode, expiresAt }
  }

  if (data.type === LEGACY_AUTHORIZED_MESSAGE) {
    const state = typeof data.state === "string" ? data.state : ""
    const code = typeof data.code === "string" ? data.code : ""
    if (!state || !code) return { accept: false, reason: "invalid_payload" }
    if (input.expectedState && state !== input.expectedState) {
      return { accept: false, reason: "state_mismatch" }
    }
    return { accept: true, kind: "code", code, state }
  }

  if (data.type === LEGACY_DENIED_MESSAGE) {
    const state = typeof data.state === "string" ? data.state : ""
    const code = typeof data.code === "string" ? data.code : ""
    if (!state) return { accept: false, reason: "invalid_payload" }
    if (input.expectedState && state !== input.expectedState) {
      return { accept: false, reason: "state_mismatch" }
    }
    return { accept: true, kind: "denied", code, state }
  }

  return { accept: false, reason: "invalid_payload" }
}

/** 哪些领取错误可以再试（其余交给用户处理）。 */
export function isRetryableClaimError(error: unknown): boolean {
  if (!(error instanceof PluginApiError)) return false
  if (error.kind === "network" || error.kind === "timeout") return true
  if (error.kind === "rate-limited" || error.kind === "server") return true
  // 409 只有「同一请求正在处理」可重试；ALREADY_EXISTS（领取码已被用）/ FAILED_PRECONDITION 都是终态。
  if (error.kind === "conflict") return error.code === "IDEMPOTENCY_IN_PROGRESS"
  return false
}

export interface ClaimWithRetryOptions {
  client: PluginClient
  claimCode: string
  sleep?: (milliseconds: number) => Promise<void>
  intervalMs?: number
  maxAttempts?: number
  onAttempt?: (attempt: number) => void
}

/**
 * claim-code 轮询（《数据从哪里来》 的「约 1.5s 间隔」兜底）：
 * claim 本身是一次性消费，所以只在网络/限流/5xx 等可恢复错误时重试，成功即停；
 * 终态错误（400/409 ALREADY_EXISTS/422/426）立即抛出，由 UI 提示重新授权。
 */
export async function claimWithRetry(options: ClaimWithRetryOptions): Promise<PluginClaimResponse> {
  const sleep =
    options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const intervalMs = options.intervalMs ?? CLAIM_POLL_INTERVAL_MS
  const maxAttempts = Math.max(1, options.maxAttempts ?? CLAIM_POLL_MAX_ATTEMPTS)
  let lastError: unknown
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    options.onAttempt?.(attempt)
    try {
      return await options.client.claim({ claimCode: options.claimCode })
    } catch (error) {
      lastError = error
      if (!isRetryableClaimError(error) || attempt === maxAttempts) throw error
      await sleep(intervalMs)
    }
  }
  throw lastError
}

/** 授权流程对外状态（UI 直接展示 message）。 */
export type AuthorizationPhase =
  "idle" | "awaiting-claim-code" | "claiming" | "exchanging" | "connected" | "error"

export interface AuthorizationFlowSnapshot {
  phase: AuthorizationPhase
  platform: PluginPlatform | null
  message: string
  /** 失败时的稳定错误码（可选，UI 可据此给不同引导）。 */
  errorCode?: string
  /** 已连接时的 token 过期时间（ISO）。 */
  expiresAt?: string
}

export interface AuthorizationFlowDeps {
  apiOrigin: string
  client: PluginClient
  tokens: TokenStore
  clientVersion: string
  /** 默认 PLUGIN_RISK_VERSION；传空串表示不在 token 请求里下发 risk_version。 */
  riskVersion?: string
  now?: () => number
  /** 打开授权页（默认真实 window.open）；测试注入假实现。 */
  openPopup?: (url: string, target: string, features: string) => void
  /** 运行页 origin（默认 window.location.origin）。 */
  locationOrigin?: () => string
  sleep?: (milliseconds: number) => Promise<void>
  claimIntervalMs?: number
  claimMaxAttempts?: number
  onChange?: (snapshot: AuthorizationFlowSnapshot) => void
}

export interface AuthorizationResult {
  ok: boolean
  message: string
  token?: StoredDeviceToken
}

export interface AuthorizationFlow {
  begin(platform: PluginPlatform): Promise<{ authorizationUrl: string; state: string }>
  acceptMessage(event: AuthorizeBridgeEventLike): AuthorizeMessageVerdict
  submitClaimCode(claimCode: string, platform?: PluginPlatform): Promise<AuthorizationResult>
  forget(platform: PluginPlatform): void
  token(platform: PluginPlatform): StoredDeviceToken | null
  snapshot(): AuthorizationFlowSnapshot
}

interface PendingAuthorization {
  platform: PluginPlatform
  state: string
  /** 本地生成的 verifier（兼容旧 query 契约）；页面消息到达时会被页面 verifier 覆盖。 */
  localVerifier: string
  /** 页面通过 postMessage 交出的 verifier（现网页面的权威值）。 */
  pageVerifier?: string
  claimCode?: string
  /** 旧快路径直接给的一次性 code。 */
  code?: string
  openedAt: number
}

const CLAIM_CODE_PATTERN = new RegExp(
  "^[A-Za-z0-9_-]{" + CLAIM_CODE_MIN_LENGTH + "," + CLAIM_CODE_MAX_LENGTH + "}$",
)

/**
 * 创建授权流程。
 *
 * 不注册任何全局监听：index.ts 负责把 window.message 事件转给 acceptMessage，
 * 这样本模块在 Node 单测里可以完全离线驱动。
 */
export function createAuthorizationFlow(deps: AuthorizationFlowDeps): AuthorizationFlow {
  const now = deps.now ?? (() => Date.now())
  const originOf = deps.locationOrigin ?? (() => globalThis.location?.origin ?? "")
  const openPopup =
    deps.openPopup ??
    ((url: string, target: string, features: string) => {
      globalThis.open?.(url, target, features)
    })
  const riskVersion = deps.riskVersion ?? PLUGIN_RISK_VERSION

  let pending: PendingAuthorization | null = null
  let snapshot: AuthorizationFlowSnapshot = {
    phase: "idle",
    platform: null,
    message: "未连接：点「连接 JUFE Algo」打开授权页。",
  }

  const emit = (next: AuthorizationFlowSnapshot): AuthorizationFlowSnapshot => {
    snapshot = next
    deps.onChange?.(snapshot)
    return snapshot
  }

  const fail = (
    platform: PluginPlatform | null,
    error: unknown,
    errorCode?: string,
  ): AuthorizationResult => {
    const message = toUserMessage(error)
    emit({ phase: "error", platform, message, errorCode })
    return { ok: false, message }
  }

  /** 用 pending 里的 code + verifier 交换 token 并落 GM。 */
  const exchangePending = async (): Promise<AuthorizationResult> => {
    if (!pending)
      return fail(null, new Error("没有进行中的授权，请先点「连接 JUFE Algo」。"), "NO_PENDING")
    const platform = pending.platform
    const code = pending.code ?? (await claimPendingCode())
    const verifier = pending.pageVerifier ?? pending.localVerifier
    if (!verifier) {
      return fail(
        platform,
        new Error("没收到授权页的校验参数：请允许弹出窗口后重新点「连接 JUFE Algo」。"),
        "PKCE_VERIFIER_MISSING",
      )
    }
    emit({ phase: "exchanging", platform, message: "正在换取设备令牌…" })
    try {
      const response = await deps.client.exchangeToken({
        code,
        codeVerifier: verifier,
        riskVersion: riskVersion || undefined,
      })
      const token: StoredDeviceToken = {
        token: response.token,
        expiresAt: response.expires_at,
        platform,
        scope: response.scope,
        savedAt: now(),
      }
      deps.tokens.save(platform, token)
      pending = null
      emit({
        phase: "connected",
        platform,
        message: "已连接：本机保存了 90 天有效的同步凭据。",
        expiresAt: token.expiresAt,
      })
      return { ok: true, message: snapshot.message, token }
    } catch (error) {
      return fail(
        platform,
        error,
        error instanceof PluginApiError ? error.code : "TOKEN_EXCHANGE_FAILED",
      )
    }
  }

  /** 走 claim 通道拿一次性 code（claim_code 已在 pending 里）。 */
  const claimPendingCode = async (): Promise<string> => {
    if (!pending) throw new Error("没有进行中的授权")
    const claimCode = pending.claimCode
    if (!claimCode) {
      throw new Error(
        "没收到授权页的领取信息：请回到授权页重新点「发起授权」，或刷新页面后重新连接。",
      )
    }
    const response = await claimWithRetry({
      client: deps.client,
      claimCode,
      sleep: deps.sleep,
      intervalMs: deps.claimIntervalMs,
      maxAttempts: deps.claimMaxAttempts,
    })
    pending.code = response.plugin_code
    return response.plugin_code
  }

  const flow: AuthorizationFlow = {
    async begin(platform) {
      emit({ phase: "awaiting-claim-code", platform, message: "正在打开授权页…" })
      let pair: PkcePair
      try {
        pair = await createPkcePair()
      } catch (error) {
        const result = fail(platform, error, "PKCE_UNAVAILABLE")
        throw new Error(result.message, { cause: error })
      }
      const state = createAuthorizeState()
      const url = buildAuthorizeUrl({
        apiOrigin: deps.apiOrigin,
        platform,
        state,
        codeChallenge: pair.challenge,
        clientVersion: deps.clientVersion,
        openerOrigin: originOf(),
      })
      pending = {
        platform,
        state,
        localVerifier: pair.verifier,
        openedAt: now(),
      }
      const target = "jufe-authorize-" + Math.random().toString(36).slice(2, 10)
      try {
        openPopup(url, target, buildPopupFeatures())
      } catch {
        /* 弹窗被拦截：仍提示用户手动打开下面的链接 */
      }
      emit({
        phase: "awaiting-claim-code",
        platform,
        message: "已打开授权页：在网页上点「发起授权」，完成后面板会自动同步。",
      })
      return { authorizationUrl: url, state }
    },

    acceptMessage(event) {
      const verdict = evaluateAuthorizeMessage({
        event,
        apiOrigin: deps.apiOrigin,
        expectedState: pending?.state,
        expectedPlatform: pending?.platform ?? null,
      })
      if (!verdict.accept) return verdict
      if (!pending) {
        // 没有进行中的授权（例如用户在别的标签页发起）：忽略但记录原因，避免误用别人的 verifier。
        return { accept: false, reason: "state_mismatch" }
      }
      if (verdict.kind === "pkce") {
        pending.pageVerifier = verdict.verifier
        emit({
          phase: "awaiting-claim-code",
          platform: pending.platform,
          message: "已收到授权页的校验参数，正在等待授权页完成领取…",
        })
        return verdict
      }
      if (verdict.kind === "claim") {
        // 快路径：授权页已把领取码交给脚本。仍然走 claim 轮询（《数据从哪里来》），
        // 手工粘贴 submitClaimCode 只是兜底，两条路最终都用 pending 的 verifier 换 token。
        pending.claimCode = verdict.claimCode
        emit({
          phase: "claiming",
          platform: pending.platform,
          message: "已收到授权页的领取信息，正在完成连接…",
        })
        void flow.submitClaimCode(verdict.claimCode, pending.platform)
        return verdict
      }

      if (verdict.kind === "code") {
        pending.code = verdict.code
        emit({
          phase: "exchanging",
          platform: pending.platform,
          message: "已收到授权码，正在换取设备令牌…",
        })
        void exchangePending()
        return verdict
      }
      pending = null
      emit({
        phase: "error",
        platform: snapshot.platform,
        message: "授权被取消" + (verdict.code ? "（" + verdict.code + "）" : "") + "。",
        errorCode: verdict.code || "USER_CANCELLED",
      })
      return verdict
    },

    async submitClaimCode(claimCode, platform) {
      const trimmed = String(claimCode ?? "").trim()
      if (!CLAIM_CODE_PATTERN.test(trimmed)) {
        emit({
          phase: "error",
          platform: pending?.platform ?? platform ?? snapshot.platform,
          message: "授权信息格式不对：请回到授权页重新点「发起授权」。",
          errorCode: "INVALID_CLAIM_CODE",
        })
        return { ok: false, message: snapshot.message }
      }
      if (!pending) {
        // 允许先粘贴后连接：用当前平台建一个占位 pending（没有 verifier，交换时会给出明确提示）。
        if (!platform) {
          emit({
            phase: "error",
            platform: null,
            message: "没有进行中的授权：请先点「连接 JUFE Algo」完成连接。",
            errorCode: "NO_PENDING",
          })
          return { ok: false, message: snapshot.message }
        }
        emit({ phase: "claiming", platform, message: "正在领取授权码…" })
        pending = {
          platform,
          state: "",
          localVerifier: "",
          claimCode: trimmed,
          openedAt: now(),
        }
      } else {
        pending.claimCode = trimmed
        emit({ phase: "claiming", platform: pending.platform, message: "正在领取授权码…" })
      }
      try {
        await claimPendingCode()
      } catch (error) {
        return fail(
          pending.platform,
          error,
          error instanceof PluginApiError ? error.code : "CLAIM_FAILED",
        )
      }
      return exchangePending()
    },

    forget(platform) {
      deps.tokens.clear(platform)
      if (pending && pending.platform === platform) pending = null
      emit({
        phase: "idle",
        platform,
        message: "已在本机忘记授权。要彻底撤销，请到网页「插件授权」页撤销该设备。",
      })
    },

    token(platform) {
      const stored = deps.tokens.load(platform)
      if (!stored) return null
      const expiresAt = Date.parse(stored.expiresAt)
      if (!Number.isFinite(expiresAt) || expiresAt <= now()) {
        deps.tokens.clear(platform)
        return null
      }
      return stored
    },

    snapshot() {
      return snapshot
    },
  }

  // 初始状态：有本地 token 就显示已连接（不联网校验）
  const platformHint = snapshot.platform
  if (!platformHint) {
    for (const platform of ["LUOGU", "QOJ", "ATCODER"] as const) {
      const stored = flow.token(platform)
      if (stored) {
        snapshot = {
          phase: "connected",
          platform,
          message: "已连接：本机有有效的同步凭据。",
          expiresAt: stored.expiresAt,
        }
        break
      }
    }
  }

  return flow
}

/** 供 UI/日志复用的重启上限（避免重复定义）。 */
export const AUTHORIZE_MAX_RESTARTS = PLUGIN_MAX_SYNC_RESTARTS
