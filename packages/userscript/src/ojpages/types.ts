// =============================================================================
// packages/userscript/src/ojpages/types.ts — 页面抓取端口类型与 OjPageError
//
// 职责：定义 OjResponse / OjRecordPage 与统一错误码 OjPageError。
// 不负责：任何平台解析、网络请求或重试（在各自平台模块与 source 里）。
// 依赖：protocol 的 PluginSyncRecord 类型。
// 约束：错误码固定为 LOGIN_REQUIRED / CHALLENGE / LAYOUT_CHANGED / ACCOUNT_MISMATCH /
//       PAGE_UNAVAILABLE / PAGE_LIMIT，sync.ts 与 copy.ts 按这些码给用户下一步。
// =============================================================================
import type { PluginSyncRecord } from "../protocol"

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
