/**
 * 浏览器同步插件授权页纯函数（不依赖 DOM，便于单测）。
 *
 * 契约来源：docs/implementation_plan.md v5 §6.4.1「授权页契约（必须与脚本一致，写死不要改）」。
 * 本文件只负责 query 解析与校验、请求体 / 回传消息构造、设备列表归一化；
 * DOM、window.opener、路由跳转留在页面组件里，保证纯函数可单测。
 */

/** 授权页路由（脚本 window.open 打开的地址） */
export const PLUGIN_AUTHORIZE_ROUTE = "/plugin/sync/authorize"

/** 授权成功回传消息类型（脚本按此名字匹配，不可改） */
export const PLUGIN_AUTHORIZED_MESSAGE = "jufe.sync.authorized"

/** 取消 / 失败回传消息类型（脚本按此名字匹配，不可改） */
export const PLUGIN_DENIED_MESSAGE = "jufe.sync.denied"

/** 固定同步范围 */
export const PLUGIN_SCOPE = "oj.sync"

/** 固定客户端类型 */
export const PLUGIN_CLIENT_KIND = "userscript"

/** 用户脚本安装地址（Vite 会把 public/ 原样拷进 dist） */
export const PLUGIN_USERSCRIPT_URL = "/userscript/jufe-algo-sync.user.js"

/** 当前支持的平台（与后端 platform 枚举一致，注意大小写） */
export const PLUGIN_PLATFORMS = ["LuoGu", "QOJ", "AtCoder"] as const
export type PluginPlatform = (typeof PLUGIN_PLATFORMS)[number]

/** 平台中文展示名 */
export const PLUGIN_PLATFORM_LABELS: Record<PluginPlatform, string> = {
  LuoGu: "洛谷",
  QOJ: "QOJ",
  AtCoder: "AtCoder",
}

/**
 * 授权页回传消息的 opener 白名单：只有脚本实际运行的洛谷 / QOJ / AtCoder 域。
 *
 * 背景（F6 修 P0）：postMessage 的 targetOrigin 必须是**接收方（opener）**的 origin，
 * 不能是本站 origin（本站与洛谷/QOJ/AtCoder 跨域，传错会被浏览器静默丢弃，授权码永远回不去）。
 * 白名单只放这三个精确 origin，任何其它来源都不作为 targetOrigin。
 */
export const PLUGIN_OPENER_ORIGIN_WHITELIST = [
  "https://www.luogu.com.cn",
  "https://luogu.com.cn",
  "https://qoj.ac",
  "https://atcoder.jp",
] as const

/** 平台 → opener origin 候选：query.origin 与 document.referrer 都不可用时逐个 postMessage（不匹配的自然丢弃）。 */
export const PLUGIN_OPENER_ORIGIN_CANDIDATES: Record<PluginPlatform, readonly string[]> = {
  LuoGu: ["https://www.luogu.com.cn", "https://luogu.com.cn"],
  QOJ: ["https://qoj.ac"],
  AtCoder: ["https://atcoder.jp"],
}

/** 归一化 origin（scheme://host[:port]）；非法 / 空值返回 ""。 */
export const normalizePluginOrigin = (value: unknown): string => {
  const text = typeof value === "string" ? value.trim() : ""
  if (!text) return ""
  try {
    return new URL(text).origin
  } catch {
    return ""
  }
}

/** origin 是否在授权页回传白名单内（精确匹配，不做前缀/通配）。 */
export const isAllowedPluginOpenerOrigin = (value: unknown): boolean => {
  const origin = normalizePluginOrigin(value)
  return origin !== "" && (PLUGIN_OPENER_ORIGIN_WHITELIST as readonly string[]).includes(origin)
}

export type PluginOpenerOriginSource = "query" | "referrer" | "candidates" | "none"

export interface PluginOpenerOriginResolution {
  /** 首选 targetOrigin：query.origin 或 document.referrer 命中白名单时给出；为空表示需要走候选回退 */
  origin: string
  source: PluginOpenerOriginSource
  /** 实际要逐个 postMessage 的 origin 列表（source=query/referrer 时只有 1 个） */
  candidates: string[]
}

/**
 * 计算授权页回传消息的 targetOrigin（F6）。
 * 优先级：query.origin（脚本用 location.origin 传入）→ document.referrer 的 origin → 平台候选列表。
 * 三者都必须过白名单；白名单外的一律忽略，绝不把任意 origin 当 targetOrigin。
 */
export const resolvePluginOpenerOrigins = (input: {
  openerOrigin?: unknown
  referrer?: unknown
  platform?: PluginPlatform | null
}): PluginOpenerOriginResolution => {
  const fromQuery = normalizePluginOrigin(input.openerOrigin)
  if (fromQuery && isAllowedPluginOpenerOrigin(fromQuery)) {
    return { origin: fromQuery, source: "query", candidates: [fromQuery] }
  }
  const fromReferrer = normalizePluginOrigin(input.referrer)
  if (fromReferrer && isAllowedPluginOpenerOrigin(fromReferrer)) {
    return { origin: fromReferrer, source: "referrer", candidates: [fromReferrer] }
  }
  const candidates = input.platform ? [...PLUGIN_OPENER_ORIGIN_CANDIDATES[input.platform]] : []
  if (candidates.length > 0) {
    return { origin: "", source: "candidates", candidates }
  }
  return { origin: "", source: "none", candidates: [] }
}

/** 授权页错误码：优先复用后端  授权域错误码，前端本地失败码只用于提示 */
export const PLUGIN_ERROR_CODES = {
  invalidState: "INVALID_STATE",
  invalidPlatform: "INVALID_PLATFORM",
  invalidScope: "INVALID_SCOPE",
  invalidClientKind: "INVALID_CLIENT_KIND",
  invalidClientVersion: "INVALID_CLIENT_VERSION",
  invalidPkceChallenge: "INVALID_PKCE_CHALLENGE",
  riskVersionMismatch: "RISK_VERSION_MISMATCH",
  connectRequired: "CONNECT_REQUIRED",
  invalidOjUid: "INVALID_OJ_UID",
  stateMismatch: "AUTHORIZATION_STATE_MISMATCH",
  cancelled: "USER_CANCELLED",
  authorizeFailed: "AUTHORIZE_FAILED",
} as const

/** 授权页风险说明（与公告 / 脚本文案保持一致） */
export const PLUGIN_RISK_POINTS = [
  "只读取你在洛谷 / QOJ / AtCoder 的本人提交记录（题目、时间、语言、判题结果），不读取题解或代码内容。",
  "只使用你当前浏览器的登录态，插件不会获取、保存或上传你的账号密码。",
  "授权按设备记录，可随时在「修改个人资料 → 浏览器同步插件」里撤销。",
] as const

/** 插件安装三步指引（修改个人资料页展示） */
export const PLUGIN_INSTALL_STEPS = [
  "安装 Tampermonkey（油猴）浏览器扩展。",
  "点「安装 / 更新油猴脚本」链接安装脚本，并确认脚本已启用。",
  "打开洛谷 / QOJ / AtCoder 页面，点插件悬浮窗的「连接」，在弹窗里确认授权。",
] as const

/** 授权页 query（兼容 vue-router 的 Record 与 URLSearchParams，便于单测） */
export type PluginAuthorizeQuery = Record<string, unknown> | URLSearchParams

/** 解析并校验通过后的授权参数（字段名统一转成 camelCase） */
export interface PluginAuthorizeParams {
  state: string
  codeChallenge: string
  codeChallengeMethod: "S256"
  platform: PluginPlatform
  ojUid: string
  clientKind: typeof PLUGIN_CLIENT_KIND
  clientVersion: string
  riskVersion: string
  scope: typeof PLUGIN_SCOPE
  /** 脚本 window.open 时传入的运行页 origin（未经白名单校验，展示/回传前由 resolvePluginOpenerOrigins 过滤） */
  openerOrigin: string
}

export interface PluginAuthorizeParseSuccess {
  ok: true
  params: PluginAuthorizeParams
}

export interface PluginAuthorizeParseFailure {
  ok: false
  /** 原始 state（可能为空串）：取消 / 失败回传时原样带回，由脚本自行比对 */
  state: string
  code: string
  message: string
}

export type PluginAuthorizeParseResult = PluginAuthorizeParseSuccess | PluginAuthorizeParseFailure

/** POST /api/user/plugin/luogu/authorize-code 请求体（后端 B2 契约 ） */
export interface PluginAuthorizeCodeRequest {
  platform: PluginPlatform
  ojUid: string
  clientKind: string
  clientVersion: string
  codeChallenge: string
  codeChallengeMethod: "S256"
  state: string
  riskAccepted: boolean
  riskVersion: string
  scope: string
}

/** 授权成功 / 取消回传给脚本的消息载荷（写死） */
export interface PluginAuthorizedMessage {
  type: typeof PLUGIN_AUTHORIZED_MESSAGE
  state: string
  code: string
}

export interface PluginDeniedMessage {
  type: typeof PLUGIN_DENIED_MESSAGE
  state: string
  code: string
}

export type PluginBridgeMessage = PluginAuthorizedMessage | PluginDeniedMessage

/** 设备授权状态（前端按 expires_at / revoked_at 推导） */
export type PluginAuthorizationStatus = "active" | "expired" | "revoked"

/** 已授权设备（列表展示用；后端字段缺失时给安全默认值） */
export interface PluginAuthorizationInfo {
  id: number
  provider: string
  platform: string
  platformLabel: string
  ojUid: string
  clientVersion: string
  acceptedAt: number
  expiresAt: number
  lastUsedAt: number
  revokedAt: number
  status: PluginAuthorizationStatus
}

// 以下规则与后端 app/user/internal/service/plugin_authorization.go 的校验保持一致，
// 前端先拦一遍只是为了少一次失败往返；最终以服务端校验为准。
const STATE_MIN_LENGTH = 16
const STATE_MAX_LENGTH = 256
const BASE64URL_43_PATTERN = /^[A-Za-z0-9_-]{43}$/
const LUOGU_UID_PATTERN = /^[1-9][0-9]{0,18}$/
const QOJ_USERNAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/
const ATCODER_USERNAME_PATTERN = /^[A-Za-z0-9_]{1,64}$/

/** 与后端 validatePluginState 一致：只校验长度 16~256 */
const isValidState = (value: string): boolean =>
  value.length >= STATE_MIN_LENGTH && value.length <= STATE_MAX_LENGTH

/** 与后端 validatePluginOjUID 一致：洛谷纯数字 UID，QOJ/AtCoder 字母数字下划线 */
const isValidOjUid = (platform: PluginPlatform, value: string): boolean =>
  platform === "LuoGu"
    ? LUOGU_UID_PATTERN.test(value)
    : platform === "AtCoder"
      ? ATCODER_USERNAME_PATTERN.test(value)
      : QOJ_USERNAME_PATTERN.test(value)

/** 读取 query 单个值：数组取第一个，null/undefined 归一为空串，统一 trim */
const readQueryValue = (query: PluginAuthorizeQuery, key: string): string => {
  if (typeof URLSearchParams !== "undefined" && query instanceof URLSearchParams) {
    return (query.get(key) || "").trim()
  }
  const raw = (query as Record<string, unknown>)[key]
  if (Array.isArray(raw)) return String(raw[0] ?? "").trim()
  if (raw === null || raw === undefined) return ""
  return String(raw).trim()
}

const parseFailure = (
  state: string,
  code: string,
  message: string,
): PluginAuthorizeParseFailure => ({
  ok: false,
  state,
  code,
  message,
})

/** 平台名归一：接受大小写差异，其余返回 null（非法平台） */
export const normalizePluginPlatform = (value: string): PluginPlatform | null => {
  const text = String(value || "").trim()
  const matched = PLUGIN_PLATFORMS.find((item) => item.toLowerCase() === text.toLowerCase())
  return matched ?? null
}

/** 是否为插件支持同步的平台（Profile 页引导链接用） */
export const isPluginPlatform = (value: string): value is PluginPlatform =>
  normalizePluginPlatform(value) !== null

/**
 * 解析并校验授权页 query。
 * 任一项不合法都返回 ok:false + 错误码 + 中文提示，页面据此展示错误并回传 denied。
 */
export const parsePluginAuthorizeQuery = (
  query: PluginAuthorizeQuery,
): PluginAuthorizeParseResult => {
  const state = readQueryValue(query, "state")
  if (!isValidState(state)) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.invalidState,
      "授权链接不完整，请回到插件面板重新点「连接」。",
    )
  }

  const method = readQueryValue(query, "code_challenge_method")
  const codeChallenge = readQueryValue(query, "code_challenge")
  if (method !== "S256" || !BASE64URL_43_PATTERN.test(codeChallenge)) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.invalidPkceChallenge,
      "授权校验未通过，请更新插件后重试。",
    )
  }

  const platform = normalizePluginPlatform(readQueryValue(query, "platform"))
  if (!platform) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.invalidPlatform,
      "授权请求的平台不受支持（仅支持洛谷 / QOJ / AtCoder），请更新插件后重试。",
    )
  }

  const ojUid = readQueryValue(query, "oj_uid")
  if (!ojUid) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.connectRequired,
      "授权请求缺少 OJ 账号，请先在「修改个人资料」绑定洛谷 / QOJ / AtCoder 账号后重试。",
    )
  }
  if (!isValidOjUid(platform, ojUid)) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.invalidOjUid,
      platform === "LuoGu"
        ? "洛谷账号应为数字 UID，请先在「修改个人资料」重新绑定后再授权。"
        : platform === "AtCoder"
          ? "AtCoder 用户名只能包含字母、数字、下划线，请先在「修改个人资料」重新绑定后再授权。"
          : "QOJ 用户名只能包含字母、数字、下划线，请先在「修改个人资料」重新绑定后再授权。",
    )
  }

  const clientKind = readQueryValue(query, "client_kind")
  if (clientKind !== PLUGIN_CLIENT_KIND) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.invalidClientKind,
      "插件与本站版本不匹配，请更新插件后重试。",
    )
  }

  const clientVersion = readQueryValue(query, "client_version")
  if (clientVersion.length === 0 || clientVersion.length > 32) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.invalidClientVersion,
      "插件版本过旧，请更新插件后重试。",
    )
  }

  const riskVersion = readQueryValue(query, "risk_version")
  if (riskVersion.length === 0 || riskVersion.length > 32) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.riskVersionMismatch,
      "授权信息不完整，请刷新插件（或重新安装脚本）后重试。",
    )
  }

  const scope = readQueryValue(query, "scope")
  if (scope !== PLUGIN_SCOPE) {
    return parseFailure(
      state,
      PLUGIN_ERROR_CODES.invalidScope,
      "授权范围不完整，请更新插件后重试。",
    )
  }

  return {
    ok: true,
    params: {
      state,
      codeChallenge,
      codeChallengeMethod: "S256",
      platform,
      ojUid,
      clientKind: PLUGIN_CLIENT_KIND,
      clientVersion,
      riskVersion,
      scope: PLUGIN_SCOPE,
      openerOrigin: normalizePluginOrigin(readQueryValue(query, "origin")),
    },
  }
}

/** 构造 authorize-code 请求体：risk_accepted 由用户点「确认连接」即视为 true */
export const buildPluginAuthorizeCodeRequest = (
  params: PluginAuthorizeParams,
): PluginAuthorizeCodeRequest => ({
  platform: params.platform,
  ojUid: params.ojUid,
  clientKind: params.clientKind,
  clientVersion: params.clientVersion,
  codeChallenge: params.codeChallenge,
  codeChallengeMethod: params.codeChallengeMethod,
  state: params.state,
  riskAccepted: true,
  riskVersion: params.riskVersion,
  scope: params.scope,
})

/** 构造授权成功消息 */
export const buildPluginAuthorizedMessage = (
  state: string,
  code: string,
): PluginAuthorizedMessage => ({
  type: PLUGIN_AUTHORIZED_MESSAGE,
  state,
  code,
})

/** 构造取消 / 失败消息 */
export const buildPluginDeniedMessage = (state: string, code: string): PluginDeniedMessage => ({
  type: PLUGIN_DENIED_MESSAGE,
  state,
  code,
})

/**
 * 授权页 → 插件（opener）的现网消息类型（W3d-07 / I-172）。
 *
 * 注意方向：JUFE 授权页把消息发给**打开它的洛谷/QOJ/AtCoder 窗口**，targetOrigin 必须是
 * 白名单里的 opener origin；用本站 origin 会被浏览器静默丢弃（I-172 的根因）。
 * 插件侧 packages/userscript/src/auth.ts 的 AUTHORIZE_MESSAGE_PKCE / CLAIM 必须逐字一致。
 */
export const PLUGIN_PKCE_MESSAGE = "jufe-algo:plugin-pkce"
export const PLUGIN_CLAIM_MESSAGE = "jufe-algo:plugin-claim"

/** 消息里的平台写法（与后端/插件一致，大写）。 */
export type PluginMessagePlatform = "LUOGU" | "QOJ" | "ATCODER"

/** PKCE verifier 交接消息：插件据此完成 POST /api/plugin/tokens 的 PKCE 校验。 */
export interface PluginPkceMessage {
  type: typeof PLUGIN_PKCE_MESSAGE
  platform: PluginMessagePlatform
  code_verifier: string
}

/** 领取码快路径消息：插件收到后仍走 claim 轮询（《数据从哪里来》），手工粘贴只是兜底。 */
export interface PluginClaimMessage {
  type: typeof PLUGIN_CLAIM_MESSAGE
  platform: PluginMessagePlatform
  claim_code: string
  /** 领取码过期时间（ISO date-time，可选，仅用于插件展示倒计时）。 */
  expires_at?: string
}

export type PluginOpenerMessage = PluginPkceMessage | PluginClaimMessage

/** 后端平台枚举（大写）→ 授权页消息平台键；页面内部混用 LUOGU 与 LuoGu 两种写法。 */
export const pluginMessagePlatform = (platform: string): PluginMessagePlatform => {
  const key = platform.trim().toUpperCase()
  if (key === "LUOGU" || key === "ATCODER") return key
  return "QOJ"
}

/** 构造 verifier 交接消息（平台统一大写，字段名与插件解析一致）。 */
export const buildPluginPkceMessage = (
  platform: PluginMessagePlatform,
  codeVerifier: string,
): PluginPkceMessage => ({
  type: PLUGIN_PKCE_MESSAGE,
  platform,
  code_verifier: codeVerifier,
})

/** 构造领取码消息；expires_at 缺省时不带该字段。 */
export const buildPluginClaimMessage = (
  platform: PluginMessagePlatform,
  claimCode: string,
  expiresAt?: string,
): PluginClaimMessage => ({
  type: PLUGIN_CLAIM_MESSAGE,
  platform,
  claim_code: claimCode,
  ...(expiresAt ? { expires_at: expiresAt } : {}),
})

/** 脚本运行站点（JUFE）origin：脚本侧校验授权页消息 `event.origin` 必须等于它（与脚本 JUFE_AUTH_ORIGIN 一致）。 */
export const PLUGIN_AUTH_ORIGIN = "https://47.98.117.254"

/** 授权页 → 脚本 的 message 事件最小子集（脚本侧接收判定用，便于单测注入） */
export interface PluginBridgeMessageEventLike {
  origin?: unknown
  source?: unknown
  data?: unknown
}

export interface PluginAuthorizationMessageVerdict {
  accept: boolean
  /** event.source 是否等于打开弹窗（F7 起只作加分校验：Tampermonkey 沙箱下可能不相等） */
  sourceMatched: boolean
  reason: "ok" | "origin_mismatch" | "state_mismatch" | "invalid_payload"
}

/** 是否为合法的 `jufe.sync.authorized` 载荷（类型 + state/code 非空） */
export const isPluginAuthorizedPayload = (value: unknown): value is PluginAuthorizedMessage => {
  if (!value || typeof value !== "object") return false
  const message = value as Record<string, unknown>
  return (
    message.type === PLUGIN_AUTHORIZED_MESSAGE &&
    typeof message.state === "string" &&
    message.state.length > 0 &&
    typeof message.code === "string" &&
    message.code.length > 0
  )
}

/** 是否为合法的 `jufe.sync.denied` 载荷 */
export const isPluginDeniedPayload = (value: unknown): value is PluginDeniedMessage => {
  if (!value || typeof value !== "object") return false
  const message = value as Record<string, unknown>
  return (
    message.type === PLUGIN_DENIED_MESSAGE &&
    typeof message.state === "string" &&
    message.state.length > 0 &&
    typeof message.code === "string"
  )
}

/**
 * 授权页消息接收判定（F7，`createAuthorizationMessageReceiver` 的参考实现）。
 * 规则：`event.origin === 本站 origin` + 载荷类型合法 + `state` 匹配 → 接受；
 * `event.source === popup` 只作加分校验（相等立即接受，不相等仍接受并记录）。
 * 安全性由 state 随机不可猜 + origin 精确 + 授权码 2 分钟一次性 + PKCE 保证。
 */
export const evaluatePluginAuthorizationMessage = (input: {
  event: PluginBridgeMessageEventLike
  expectedOrigin?: string
  expectedState: string
  expectedSource?: unknown
}): PluginAuthorizationMessageVerdict => {
  const event = input.event ?? {}
  const expectedOrigin = input.expectedOrigin ?? PLUGIN_AUTH_ORIGIN
  if (event.origin !== expectedOrigin)
    return { accept: false, sourceMatched: false, reason: "origin_mismatch" }
  if (!isPluginAuthorizedPayload(event.data)) {
    return { accept: false, sourceMatched: false, reason: "invalid_payload" }
  }
  if (event.data.state !== input.expectedState) {
    return { accept: false, sourceMatched: false, reason: "state_mismatch" }
  }
  const sourceMatched =
    input.expectedSource === undefined ? true : event.source === input.expectedSource
  return { accept: true, sourceMatched, reason: "ok" }
}

/** denied 消息判定（F7：同样只要求 origin 精确 + state 匹配，不硬校验 source） */
export const evaluatePluginDeniedMessage = (input: {
  event: PluginBridgeMessageEventLike
  expectedOrigin?: string
  expectedState: string
}): {
  accept: boolean
  reason: "ok" | "origin_mismatch" | "state_mismatch" | "invalid_payload"
} => {
  const event = input.event ?? {}
  const expectedOrigin = input.expectedOrigin ?? PLUGIN_AUTH_ORIGIN
  if (event.origin !== expectedOrigin) return { accept: false, reason: "origin_mismatch" }
  if (!isPluginDeniedPayload(event.data)) return { accept: false, reason: "invalid_payload" }
  if (event.data.state !== input.expectedState) return { accept: false, reason: "state_mismatch" }
  return { accept: true, reason: "ok" }
}

/** window.opener 的最小接口：只要求 postMessage，便于单测注入假对象 */
export interface PluginMessageTarget {
  postMessage: (message: unknown, targetOrigin: string) => void
}

/**
 * 向脚本回传消息。
 * targetOrigin 必须是**接收方**的精确 origin（opener = 洛谷/QOJ/AtCoder 页面，走 PLUGIN_OPENER_ORIGIN_WHITELIST），
 * 不能用本站 origin、也不能用 "*"（F6 修 P0 的根因，勿回退）；无 opener / 无可用 origin 时返回 false，
 * 由页面显示「请从插件面板打开」的提示，绝不静默。
 */
export const postPluginMessage = (
  target: PluginMessageTarget | null | undefined,
  message: PluginBridgeMessage | PluginOpenerMessage,
  targetOrigin: string,
): boolean => {
  if (!target || typeof target.postMessage !== "function") return false
  if (!targetOrigin || targetOrigin === "null" || targetOrigin === "*") return false
  try {
    target.postMessage(message, targetOrigin)
    return true
  } catch {
    return false
  }
}

/**
 * 把同一批消息投递到多个候选 origin（I-172 的候选回退）。
 *
 * 只接受白名单内的精确 origin（去重、拒绝通配），逐个 postMessage；
 * 浏览器的跨域 postMessage 对不匹配的 origin 是**静默丢弃**（不抛错），
 * 所以 postedOrigins 表示「已按该 origin 发出」，不保证对方真的接收。
 * 绝对不要把本站 origin 传进来（白名单会拦下）。
 */
export interface PluginOpenerPostResult {
  /** 实际调用过 postMessage 的 origin（白名单内、去重、保持入参顺序）。 */
  attemptedOrigins: string[]
  /** 未抛错的 origin（跨域不匹配时仍可能被浏览器丢弃）。 */
  postedOrigins: string[]
}

export const postPluginMessagesToOpener = (
  target: PluginMessageTarget | null | undefined,
  messages: readonly PluginOpenerMessage[],
  origins: readonly string[],
): PluginOpenerPostResult => {
  if (!target || typeof target.postMessage !== "function") {
    // 没有 opener（直接访问本页/被浏览器拦截）：什么都没发，绝不改投别的 origin。
    return { attemptedOrigins: [], postedOrigins: [] }
  }
  const attemptedOrigins: string[] = []
  const postedOrigins: string[] = []
  const seen = new Set<string>()
  for (const candidate of origins) {
    const origin = normalizePluginOrigin(candidate)
    if (!origin || seen.has(origin) || !isAllowedPluginOpenerOrigin(origin)) continue
    seen.add(origin)
    attemptedOrigins.push(origin)
    let posted = true
    for (const message of messages) {
      if (!postPluginMessage(target, message, origin)) {
        posted = false
        break
      }
    }
    if (posted) postedOrigins.push(origin)
  }
  return { attemptedOrigins, postedOrigins }
}

/**
 * 从授权页的「当前上下文」算出 opener origin 候选（F6/I-172 的唯一入口）。
 *
 * 优先级：脚本 window.open 时带的 query.origin → document.referrer 的 origin → 平台候选表；
 * 三者都过白名单，白名单外一律忽略。页面/组合式函数只允许用本函数的结果当 targetOrigin。
 */
export const resolvePluginOpenerOriginsFromContext = (input: {
  /** location.search（含前导 ?），空串表示没有 query。 */
  search?: string
  /** document.referrer（授权页由脚本从洛谷/QOJ/AtCoder 打开，通常带来源页）。 */
  referrer?: string
  /** 平台（接受 LUOGU/QOJ/LuoGu 大小写）。 */
  platform: string
}): PluginOpenerOriginResolution => {
  let openerOrigin = ""
  const search = typeof input.search === "string" ? input.search.trim() : ""
  if (search) {
    try {
      openerOrigin = new URLSearchParams(search).get("origin") ?? ""
    } catch {
      openerOrigin = ""
    }
  }
  return resolvePluginOpenerOrigins({
    openerOrigin,
    referrer: input.referrer,
    platform: normalizePluginPlatform(input.platform),
  })
}

/** 秒级时间戳归一：兼容 number、protojson 字符串与 RFC3339 字符串；非法 / 非正数返回 0 */
export const toUnixSeconds = (value: unknown): number => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value > 0 ? Math.floor(value) : 0
  }
  const text = typeof value === "string" ? value.trim() : ""
  if (!text) return 0
  if (/^\d+$/.test(text)) return Number(text)
  const parsed = Date.parse(text)
  return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0
}

/** 读取字段：优先 camelCase，兼容后端 snake_case（B2 并行实现，字段名以联调为准） */
const readField = (raw: Record<string, unknown>, camel: string, snake?: string): unknown => {
  if (raw[camel] !== undefined && raw[camel] !== null) return raw[camel]
  if (snake && raw[snake] !== undefined && raw[snake] !== null) return raw[snake]
  return undefined
}

/** 按 expires_at / revoked_at 推导设备状态 */
export const pluginAuthorizationStatus = (
  item: Pick<PluginAuthorizationInfo, "expiresAt" | "revokedAt">,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): PluginAuthorizationStatus => {
  if (item.revokedAt > 0) return "revoked"
  if (item.expiresAt > 0 && item.expiresAt <= nowSeconds) return "expired"
  return "active"
}

/** 设备状态中文名 */
export const pluginAuthorizationStatusLabel = (status: PluginAuthorizationStatus): string => {
  if (status === "active") return "生效中"
  if (status === "expired") return "已过期"
  return "已撤销"
}

/** 归一化单条设备授权：兼容 camelCase / snake_case 与字符串时间戳 */
export const normalizePluginAuthorization = (
  raw: Record<string, unknown>,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): PluginAuthorizationInfo => {
  const platform = String(readField(raw, "platform") ?? "").trim()
  const item: PluginAuthorizationInfo = {
    id: Number(readField(raw, "id", "ID") ?? 0) || 0,
    provider: String(readField(raw, "provider") ?? "").trim(),
    platform,
    platformLabel: PLUGIN_PLATFORM_LABELS[platform as PluginPlatform] || platform || "未知平台",
    ojUid: String(readField(raw, "ojUid", "oj_uid") ?? "").trim(),
    clientVersion: String(readField(raw, "clientVersion", "client_version") ?? "").trim(),
    acceptedAt:
      toUnixSeconds(readField(raw, "acceptedAt", "accepted_at")) ||
      toUnixSeconds(readField(raw, "createdAt", "created_at")),
    expiresAt: toUnixSeconds(readField(raw, "expiresAt", "expires_at")),
    lastUsedAt: toUnixSeconds(readField(raw, "lastUsedAt", "last_used_at")),
    revokedAt: toUnixSeconds(readField(raw, "revokedAt", "revoked_at")),
    status: "active",
  }
  item.status = pluginAuthorizationStatus(item, nowSeconds)
  return item
}

/** 归一化设备列表：过滤非对象项，保持后端顺序（最新在前） */
export const normalizePluginAuthorizationList = (
  rawList: unknown,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): PluginAuthorizationInfo[] => {
  if (!Array.isArray(rawList)) return []
  return rawList
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => normalizePluginAuthorization(item, nowSeconds))
}

/** POST authorize-code 的响应（只返回一次授权码；字段名兼容 snake_case） */
export interface PluginAuthorizeCodeResult {
  code: string
  state: string
  expiresAt: number
  scope: string
}

/** 归一化 authorize-code 响应：后端 protojson / 手写 JSON 均兼容 */
export const normalizePluginAuthorizeCodeResult = (raw: unknown): PluginAuthorizeCodeResult => {
  const record = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {}
  return {
    code: String(readField(record, "code") ?? "").trim(),
    state: String(readField(record, "state") ?? "").trim(),
    expiresAt: toUnixSeconds(readField(record, "expiresAt", "expires_at")),
    scope: String(readField(record, "scope") ?? "").trim(),
  }
}

/** 日期（YYYY-MM-DD）；非法 / 非正数返回 "—" */
export const formatPluginDate = (value: unknown): string => {
  const seconds = toUnixSeconds(value)
  if (seconds <= 0) return "—"
  return new Date(seconds * 1000).toLocaleDateString("sv-SE")
}

/** 日期时间（YYYY-MM-DD HH:mm）；非法 / 非正数返回 fallback */
export const formatPluginDateTime = (value: unknown, fallback = "—"): string => {
  const seconds = toUnixSeconds(value)
  if (seconds <= 0) return fallback
  return new Date(seconds * 1000).toLocaleString("sv-SE", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  })
}
