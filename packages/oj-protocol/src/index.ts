/**
 * 站点与浏览器插件共享的 OJ 协议常量（纯 TS：无 DOM、无框架、无请求）。
 *
 * 前端（src/shared/oj/*）与油猴脚本（packages/userscript/src/*）都从这里取平台键、
 * 授权页路径、消息类型、站点 origin 与同步上限，避免两端各写一份后悄悄漂移。
 */

/** 规范平台键：顺序即全站统一展示顺序（与后端 oj-catalog 一致）。 */
export const OJ_PLATFORM_CODES = [
  "CODEFORCES",
  "ATCODER",
  "NOWCODER",
  "LUOGU",
  "QOJ",
  "LEETCODE",
] as const

export type OjPlatformCode = (typeof OJ_PLATFORM_CODES)[number]

/** 走浏览器插件同步的平台子集（其余平台由服务端抓取）。 */
export const PLUGIN_PLATFORMS = ["LUOGU", "QOJ", "ATCODER"] as const

export type PluginPlatform = (typeof PLUGIN_PLATFORMS)[number]

/** 插件平台允许的站点 origin（精确匹配，不做通配；顺序即 opener 候选投递顺序）。 */
export const PLUGIN_SITE_ORIGINS: Readonly<Record<PluginPlatform, readonly string[]>> = {
  LUOGU: ["https://www.luogu.com.cn", "https://luogu.com.cn"],
  QOJ: ["https://qoj.ac"],
  ATCODER: ["https://atcoder.jp"],
}

/** 授权页唯一规范路径（前端路由与插件弹窗共用）。 */
export const PLUGIN_AUTHORIZE_PATH = "/plugin/authorize"

/** 授权页 → 插件 opener 的消息类型（必须与插件接收端逐字一致）。 */
export const PLUGIN_MESSAGE_PKCE = "jufe-algo:plugin-pkce"
export const PLUGIN_MESSAGE_CLAIM = "jufe-algo:plugin-claim"

/** 固定授权范围。 */
export const PLUGIN_SCOPE = "oj.sync"

/** 插件平台同步硬上限：页大小 / 页数 / 记录数。 */
export interface PluginPlatformLimits {
  readonly perPage: number
  readonly maxPages: number
  readonly maxRecords: number
}

/** 各插件平台的同步上限（运行时仍以服务端 start 响应里的 limits 为准）。 */
export const PLUGIN_LIMITS: Readonly<Record<PluginPlatform, PluginPlatformLimits>> = {
  LUOGU: { perPage: 20, maxPages: 500, maxRecords: 10000 },
  QOJ: { perPage: 100, maxPages: 200, maxRecords: 20000 },
  ATCODER: { perPage: 100, maxPages: 2000, maxRecords: 200000 },
}

/** 归一为规范插件平台键（trim + upper 后命中目录）；越界返回 null。 */
export const asPluginPlatform = (value: unknown): PluginPlatform | null => {
  const key = typeof value === "string" ? value.trim().toUpperCase() : ""
  return (PLUGIN_PLATFORMS as readonly string[]).includes(key) ? (key as PluginPlatform) : null
}

/** 是否为插件同步平台（只看协议边界，不用于推导绑定状态或可用动作）。 */
export const isPluginPlatform = (value: unknown): value is PluginPlatform =>
  asPluginPlatform(value) !== null
