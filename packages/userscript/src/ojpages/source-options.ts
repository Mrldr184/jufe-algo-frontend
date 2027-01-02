// =============================================================================
// packages/userscript/src/ojpages/source-options.ts — 页面数据源选项与重试策略
//
// 职责：定义 OjPageSourceOptions、单页重试次数/退避基数、瞬时错误判定与默认 sleep。
// 不负责：实际抓取与解析（平台 source / parser 负责）、同步节奏（sync.ts 负责）。
// 依赖：protocol 的平台类型、OjPageError。
// 约束：只对瞬时错误（网络/超时非 OjPageError、PAGE_UNAVAILABLE）重试；风控/登录/账号不符/
//       结构变化不重试；退避 500/1000/2000ms 最多 3 次。
// =============================================================================
import type { PluginPlatform } from "../protocol"
import { OjPageError, type OjPageFetcher } from "./types"

export interface OjPageSourceOptions {
  platform: PluginPlatform
  /** 已登录的 OJ 账号（洛谷数字 UID / QOJ / AtCoder 用户名）。 */
  account: string
  origin: string
  fetchPage: OjPageFetcher
  /** 每页条数（默认按平台上限：洛谷 20、QOJ/AtCoder 100）。 */
  perPage?: number
  /** 重试退避用（单测/模拟注入即时实现；默认真 sleep）。 */
  retrySleep?: (milliseconds: number) => Promise<void>
}

/** 单页抓取的重试次数与退避基数（仅瞬时错误；风控/登录/账号不符不重试）。 */
export const PLUGIN_PAGE_FETCH_RETRIES = 3
export const PLUGIN_PAGE_RETRY_BASE_MS = 500

export const defaultRetrySleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds))

/** 瞬时错误才重试：网络/超时（非 OjPageError）与「OJ 记录页暂时不可用」。 */
export function isTransientFetchError(error: unknown): boolean {
  if (error instanceof OjPageError) return error.code === "PAGE_UNAVAILABLE"
  return true
}
