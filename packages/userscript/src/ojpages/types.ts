import type { PluginPlatform, PluginSyncRecord } from "../protocol"

/** 抓取一页 HTML 的最小响应（便于单测/模拟注入）。 */
export interface OjPageResponse {
  url: string
  status: number
  text: string
}

export type OjPageFetcher = (url: string) => Promise<OjPageResponse>

export type OjPageErrorCode =
  | "LOGIN_REQUIRED"
  | "CHALLENGE"
  | "LAYOUT_CHANGED"
  | "ACCOUNT_MISMATCH"
  | "PAGE_UNAVAILABLE"
  | "PAGE_LIMIT"

/** OJ 页面异常：message 一律中文可直接展示。 */
export class OjPageError extends Error {
  readonly code: OjPageErrorCode

  constructor(code: OjPageErrorCode, message: string) {
    super(message)
    this.name = "OjPageError"
    this.code = code
  }
}

/** 允许抓取的 OJ origin（精确匹配，不做通配）。 */
export const OJ_ORIGINS: Readonly<Record<PluginPlatform, readonly string[]>> = {
  LUOGU: ["https://www.luogu.com.cn", "https://luogu.com.cn"],
  QOJ: ["https://qoj.ac"],
  ATCODER: ["https://atcoder.jp"],
}

/** 单平台页数上限（《数据从哪里来》：洛谷 500、QOJ 200、AtCoder 逻辑页 2000）。 */
export const OJ_MAX_PAGES: Readonly<Record<PluginPlatform, number>> = {
  LUOGU: 500,
  QOJ: 200,
  ATCODER: 2000,
}

export function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

export function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

export function nonNegativeInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

export function numericUid(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value)
  if (typeof value === "string" && /^[1-9][0-9]*$/.test(value)) return value
  return undefined
}
/** 记录页解析结果（remoteCount/perPage 用于 start 与进度）。 */
export interface OjRecordPage {
  remoteCount: number
  perPage: number
  records: PluginSyncRecord[]
  hasNext: boolean
  checkpoint?: string
}
