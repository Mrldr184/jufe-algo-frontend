/**
 * 文化域展示工具：日期统一按 Asia/Shanghai 展示（不依赖浏览器时区）。
 *
 * published_at / created_at / awarded_on 是 RFC3339 字符串（不是秒级时间戳），
 * 所以这里不复用旧的秒级格式化函数。
 */
import { shanghaiDateParts } from "@/shared/utils/date"

const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))

const toDate = (value: unknown): Date | null => {
  if (typeof value !== "string" || !value.trim()) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** RFC3339 → 北京时间 YYYY-MM-DD HH:mm；空值/非法值 → 「—」 */
export const formatCultureDateTime = (value?: string | null): string => {
  const date = toDate(value)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  return `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)} ${padTwo(parts.hour)}:${padTwo(parts.minute)}`
}

/** 日期 → 北京时间 YYYY-MM-DD；已是 date-only（awarded_on）时原样展示 */
export const formatCultureDate = (value?: string | null): string => {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim()
  const date = toDate(value)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  return `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)}`
}

/**
 * 文化图片的站内地址（<img src>）。
 *
 * 契约：GET /api/culture/assets/{id} 返回二进制，响应头 Cache-Control: private, max-age=86400
 * + X-Content-Type-Options: nosniff。图片是同源请求，浏览器自动带 HttpOnly 会话 Cookie，
 * 不额外拼 token；URL 只含资产 UUID（天然避开 ?id= 形式与缓存串号问题）。
 */
export const cultureAssetUrl = (assetId?: string | null): string => {
  const id = typeof assetId === "string" ? assetId.trim() : ""
  return id ? `/api/culture/assets/${encodeURIComponent(id)}` : ""
}

/** 文章详情站内路径 */
export const cultureArticlePath = (id?: string | null): string => {
  const value = typeof id === "string" ? id.trim() : ""
  return value ? `/culture/${encodeURIComponent(value)}` : "/culture"
}

/** 摘要兜底：空摘要显示一句占位，不把 null 渲染成 "null" */
export const cultureArticleSummary = (
  summary: string | null | undefined,
  fallback = "暂无摘要",
): string => {
  const text = typeof summary === "string" ? summary.trim() : ""
  return text || fallback
}

/** UUID 形状校验（荣誉表单手填 article_id 时用；不做存在性判断） */
export const isCultureUuid = (value: unknown): boolean =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim())
