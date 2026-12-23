/**
 * 授权页 ↔ 浏览器插件（opener）的 postMessage 桥（纯函数，不依赖 DOM）。
 *
 * 协议常量（消息类型、平台键、站点 origins）来自 packages/oj-protocol，与油猴脚本共享；
 * 这里只保留授权页侧的消息构造、opener origin 解析与投递。
 * 方向：授权页把消息发给**打开它的洛谷/QOJ/AtCoder 窗口**，targetOrigin 必须是白名单里的
 * opener origin；用本站 origin 或 "*" 会被浏览器静默丢弃。
 */
import {
  PLUGIN_MESSAGE_CLAIM,
  PLUGIN_MESSAGE_PKCE,
  PLUGIN_PLATFORMS,
  PLUGIN_SITE_ORIGINS,
  asPluginPlatform,
  type PluginPlatform,
} from "../../../packages/oj-protocol/src"

/** opener 白名单：由共享协议的平台站点 origin 摊平（精确匹配，顺序即回退投递顺序）。 */
const PLUGIN_OPENER_ORIGIN_WHITELIST: readonly string[] = PLUGIN_PLATFORMS.flatMap(
  (platform) => PLUGIN_SITE_ORIGINS[platform],
)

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
  return origin !== "" && PLUGIN_OPENER_ORIGIN_WHITELIST.includes(origin)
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
 * 计算授权页回传消息的 targetOrigin。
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
  const candidates = input.platform ? [...PLUGIN_SITE_ORIGINS[input.platform]] : []
  if (candidates.length > 0) {
    return { origin: "", source: "candidates", candidates }
  }
  return { origin: "", source: "none", candidates: [] }
}

/** PKCE verifier 交接消息：插件据此完成 POST /api/plugin/tokens 的 PKCE 校验。 */
export interface PluginPkceMessage {
  type: typeof PLUGIN_MESSAGE_PKCE
  platform: PluginPlatform
  code_verifier: string
}

/** 领取码快路径消息：插件收到后仍走 claim 轮询，手工粘贴只是兜底。 */
export interface PluginClaimMessage {
  type: typeof PLUGIN_MESSAGE_CLAIM
  platform: PluginPlatform
  claim_code: string
  /** 领取码过期时间（ISO date-time，可选，仅用于插件展示倒计时）。 */
  expires_at?: string
}

export type PluginOpenerMessage = PluginPkceMessage | PluginClaimMessage

/** 构造 verifier 交接消息（平台统一大写，字段名与插件解析一致）。 */
export const buildPluginPkceMessage = (
  platform: PluginPlatform,
  codeVerifier: string,
): PluginPkceMessage => ({
  type: PLUGIN_MESSAGE_PKCE,
  platform,
  code_verifier: codeVerifier,
})

/** 构造领取码消息；expires_at 缺省时不带该字段。 */
export const buildPluginClaimMessage = (
  platform: PluginPlatform,
  claimCode: string,
  expiresAt?: string,
): PluginClaimMessage => ({
  type: PLUGIN_MESSAGE_CLAIM,
  platform,
  claim_code: claimCode,
  ...(expiresAt ? { expires_at: expiresAt } : {}),
})

/** window.opener 的最小接口：只要求 postMessage，便于单测注入假对象 */
export interface PluginMessageTarget {
  postMessage: (message: unknown, targetOrigin: string) => void
}

/**
 * 向脚本回传一条消息。
 * targetOrigin 必须是**接收方**的精确 origin（opener = 洛谷/QOJ/AtCoder 页面，走白名单），
 * 不能用本站 origin、也不能用 "*"；无 opener / 无可用 origin 时返回 false。
 */
export const postPluginMessage = (
  target: PluginMessageTarget | null | undefined,
  message: PluginOpenerMessage,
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

export interface PluginOpenerPostResult {
  /** 实际调用过 postMessage 的 origin（白名单内、去重、保持入参顺序）。 */
  attemptedOrigins: string[]
  /** 未抛错的 origin（跨域不匹配时仍可能被浏览器丢弃）。 */
  postedOrigins: string[]
}

/**
 * 把同一批消息投递到多个候选 origin。
 * 只接受白名单内的精确 origin（去重、拒绝通配），逐个 postMessage；绝对不接受本站 origin。
 * 跨域 postMessage 对不匹配的 origin 会被浏览器静默丢弃，postedOrigins 只表示「已按该 origin 发出」。
 */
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
 * 从授权页的「当前上下文」算出 opener origin 候选（唯一入口）。
 * 优先级：脚本 window.open 时带的 query.origin → document.referrer 的 origin → 平台候选表；
 * 三者都过白名单，白名单外一律忽略。页面/组合式函数只允许用本函数的结果当 targetOrigin。
 */
export const resolvePluginOpenerOriginsFromContext = (input: {
  /** location.search（含前导 ?），空串表示没有 query。 */
  search?: string
  /** document.referrer（授权页由脚本从洛谷/QOJ/AtCoder 打开，通常带来源页）。 */
  referrer?: string
  /** 平台（规范键，接受任意大小写/首尾空白）。 */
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
    platform: asPluginPlatform(input.platform),
  })
}
