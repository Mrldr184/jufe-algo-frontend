// =============================================================================
// packages/userscript/src/auth.ts — 授权流程状态机（打开授权页 / postMessage 快路径 / claim 轮询 / PKCE / token 落 GM）
//
// 职责：管理一次授权的 pending 状态与快照（idle → awaiting-claim-code → claiming → exchanging →
//       connected / error）；校验授权页 postMessage、轮询领取一次性 code、PKCE 换 device token 并落 GM。
// 不负责：面板渲染（ui.ts）、同步（sync.ts）、GM 存储实现（gm.ts）、HTTP 传送与错误分类（protocol.ts）。
// 依赖：protocol 的 PluginClient/PluginApiError、gm 的 TokenStore、共享协议的授权路径与消息常量、copy.ts 文案。
// 约束：
//   · 不注册全局监听（index.ts 把 window.message 转发给 acceptMessage），本模块可离线单测；
//   · 授权页消息只接受 event.origin === apiOrigin，平台不匹配/载荷不合法直接拒绝；
//   · claim_code / plugin_code / PKCE verifier 只在内存 pending 里，不落存储、不写日志、不进 URL；
//   · 设备授权永久有效（撤销/解绑前持续可用）：不按本地日期清 token，也不展示凭据有效期。
//
// 授权页契约（/plugin/authorize）：
//   · 脚本 window.open 打开授权页（需 window.opener）；页面要求先选平台并点「发起授权」；
//   · 页面自己生成 PKCE 对，用私有接口提交 code_challenge，拿到 authorization_url + claim_code；
//   · 页面把 verifier（jufe-algo:plugin-pkce）与领取码（jufe-algo:plugin-claim）postMessage 给 opener，
//     领取码同时展示给用户，手工粘贴 submitClaimCode 是兜底通道；
//   · 脚本用 claim_code → POST /api/plugin/claims 领一次性 plugin_code → code + verifier →
//     POST /api/plugin/tokens 换 device token（落 GM，按 apiOrigin + platform 分键）。
// =============================================================================

import type { StoredDeviceToken, TokenStore } from "./gm"
import {
  PLUGIN_AUTHORIZE_PATH,
  PLUGIN_MESSAGE_CLAIM,
  PLUGIN_MESSAGE_PKCE,
  PLUGIN_PLATFORMS,
  PLUGIN_SCOPE,
  asPluginPlatform,
} from "../../oj-protocol/src"
import { copy } from "./copy"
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
export { PLUGIN_SCOPE }

/** 风险协议版本：授权页 / 后端 domain.PluginRiskVersion / 脚本三处一致；不一致 422 要求重新确认授权。 */
export const PLUGIN_RISK_VERSION = "2026-12-04-v1"

/** 授权页唯一规范路径（与站点路由、共享协议包同源）。 */
export const AUTHORIZE_PAGE_PATH = PLUGIN_AUTHORIZE_PATH

/** 授权页把 PKCE verifier 交给 opener 的消息类型。 */
export const AUTHORIZE_MESSAGE_PKCE = PLUGIN_MESSAGE_PKCE

/**
 * 授权页把一次性领取码交给 opener 的消息类型。
 * 领取仍以 claim 轮询为主通道，收到该消息只是省去手工粘贴。
 */
export const AUTHORIZE_MESSAGE_CLAIM = PLUGIN_MESSAGE_CLAIM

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
 * 现网页面只读 window.opener 完成授权；这里仍带上 state / code_challenge / platform /
 * client_* / scope / origin，页面按 platform 预选平台，其余字段保持地址自描述。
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
  | { accept: false; reason: AuthorizeMessageRejectReason }

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null
}

/**
 * 授权页消息判定。
 *
 * 规则：
 *   · event.origin 必须精确等于脚本配置的 apiOrigin（授权页 = JUFE 站点），不做前缀/通配；
 *   · PKCE / 领取码消息：校验 type + 字段形状；页面不回声 state，故只做平台匹配；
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
    const platform = asPluginPlatform(data.platform)
    if (input.expectedPlatform && platform && platform !== input.expectedPlatform) {
      return { accept: false, reason: "platform_mismatch" }
    }
    return { accept: true, kind: "pkce", platform, verifier }
  }

  if (data.type === AUTHORIZE_MESSAGE_CLAIM) {
    const claimCode = typeof data.claim_code === "string" ? data.claim_code.trim() : ""
    if (!CLAIM_CODE_PATTERN.test(claimCode)) return { accept: false, reason: "invalid_payload" }
    const platform = asPluginPlatform(data.platform)
    if (input.expectedPlatform && platform && platform !== input.expectedPlatform) {
      return { accept: false, reason: "platform_mismatch" }
    }
    const expiresAt = typeof data.expires_at === "string" ? data.expires_at : undefined
    return { accept: true, kind: "claim", platform, claimCode, expiresAt }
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
 * claim-code 轮询（约 1.5s 间隔兜底）：
 * claim 本身是一次性消费，只在网络/限流/5xx 等可恢复错误时重试，成功即停；
 * 终态错误（400/409 ALREADY_EXISTS/422/426）立即抛出，由 UI 提示重新连接。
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
    message: copy.auth.idle,
  }

  const emit = (next: AuthorizationFlowSnapshot): AuthorizationFlowSnapshot => {
    snapshot = next
    deps.onChange?.(snapshot)
    return snapshot
  }

  const authorizationErrorMessage = (error: unknown): string => {
    if (error instanceof PluginApiError) {
      const detail = error.detail ?? ""
      if (error.kind === "upgrade-required") {
        return copy.errors.upgradeRequired.reason + " " + copy.errors.upgradeRequired.nextStep
      }
      if (
        error.status === 422 &&
        (detail.includes("授权规则") || error.message.includes("授权规则"))
      ) {
        return copy.auth.errors.riskVersion
      }
      if (error.kind === "unauthorized") return copy.auth.errors.codeInvalid
      if (error.code === "ALREADY_EXISTS") return copy.auth.errors.claimUsed
    }
    return toUserMessage(error)
  }

  const fail = (
    platform: PluginPlatform | null,
    error: unknown,
    errorCode?: string,
  ): AuthorizationResult => {
    const message = authorizationErrorMessage(error)
    emit({ phase: "error", platform, message, errorCode })
    return { ok: false, message }
  }

  /** 用 claim 换到的一次性 code + verifier 交换 token 并落 GM。 */
  const exchangePending = async (code: string): Promise<AuthorizationResult> => {
    if (!pending) {
      return fail(null, new Error(copy.auth.errors.noPending), "NO_PENDING")
    }
    const platform = pending.platform
    const verifier = pending.pageVerifier ?? pending.localVerifier
    if (!verifier) {
      return fail(platform, new Error(copy.auth.errors.verifierMissing), "PKCE_VERIFIER_MISSING")
    }
    emit({ phase: "exchanging", platform, message: copy.auth.exchanging })
    try {
      const response = await deps.client.exchangeToken({
        code,
        codeVerifier: verifier,
        riskVersion: riskVersion || undefined,
      })
      const token: StoredDeviceToken = {
        token: response.token,
        ...(response.expires_at ? { expiresAt: response.expires_at } : {}),
        platform,
        scope: response.scope,
        savedAt: now(),
      }
      deps.tokens.save(platform, token)
      pending = null
      emit({
        phase: "connected",
        platform,
        message: copy.auth.connected,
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
    if (!pending) throw new Error(copy.auth.errors.noPending)
    const claimCode = pending.claimCode
    if (!claimCode) {
      throw new Error(copy.auth.errors.claimMissing)
    }
    const response = await claimWithRetry({
      client: deps.client,
      claimCode,
      sleep: deps.sleep,
      intervalMs: deps.claimIntervalMs,
      maxAttempts: deps.claimMaxAttempts,
    })
    return response.plugin_code
  }

  const flow: AuthorizationFlow = {
    async begin(platform) {
      emit({ phase: "awaiting-claim-code", platform, message: copy.auth.opening })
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
        message: copy.auth.opened,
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
          message: copy.auth.awaitingVerifier,
        })
        return verdict
      }
      if (verdict.kind === "claim") {
        // 快路径：授权页已把领取码交给脚本。仍然走 claim 轮询，手工粘贴 submitClaimCode 只是兜底，
        // 两条路最终都用 pending 的 verifier 换 token。
        pending.claimCode = verdict.claimCode
        emit({
          phase: "claiming",
          platform: pending.platform,
          message: copy.auth.receivingClaim,
        })
        void flow.submitClaimCode(verdict.claimCode, pending.platform)
        return verdict
      }
      return verdict
    },

    async submitClaimCode(claimCode, platform) {
      const trimmed = String(claimCode ?? "").trim()
      if (!CLAIM_CODE_PATTERN.test(trimmed)) {
        emit({
          phase: "error",
          platform: pending?.platform ?? platform ?? snapshot.platform,
          message: copy.auth.errors.invalidClaimCode,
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
            message: copy.auth.errors.noPendingForClaim,
            errorCode: "NO_PENDING",
          })
          return { ok: false, message: snapshot.message }
        }
        emit({ phase: "claiming", platform, message: copy.auth.claiming })
        pending = {
          platform,
          state: "",
          localVerifier: "",
          claimCode: trimmed,
          openedAt: now(),
        }
      } else {
        pending.claimCode = trimmed
        emit({ phase: "claiming", platform: pending.platform, message: copy.auth.claiming })
      }
      let code: string
      try {
        code = await claimPendingCode()
      } catch (error) {
        return fail(
          pending.platform,
          error,
          error instanceof PluginApiError ? error.code : "CLAIM_FAILED",
        )
      }
      return exchangePending(code)
    },

    forget(platform) {
      deps.tokens.clear(platform)
      if (pending && pending.platform === platform) pending = null
      emit({
        phase: "idle",
        platform,
        message: copy.auth.forgot,
      })
    },

    token(platform) {
      // 设备授权永久有效：本地只认「有没有存 token」，不按 expiresAt 清掉（撤销由服务端 401 判定）。
      return deps.tokens.load(platform)
    },

    snapshot() {
      return snapshot
    },
  }

  // 初始状态：有本地 token 就显示已连接（不联网校验）
  const platformHint = snapshot.platform
  if (!platformHint) {
    for (const platform of PLUGIN_PLATFORMS) {
      const stored = flow.token(platform)
      if (stored) {
        snapshot = {
          phase: "connected",
          platform,
          message: copy.auth.connectedStored,
        }
        break
      }
    }
  }

  return flow
}

/** 供 UI/日志复用的重启上限（避免重复定义）。 */
export const AUTHORIZE_MAX_RESTARTS = PLUGIN_MAX_SYNC_RESTARTS
