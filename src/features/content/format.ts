/**
 * 内容域展示口径（公告 / 私信）。
 *
 * 时间一律按 Asia/Shanghai 展示（后端返回 RFC 3339，带 Z 或偏移），
 * 禁止用 toLocaleString 让浏览器时区参与；文案中文。
 */
import { shanghaiDateParts } from "@/shared/utils/date"

const padTwo = (value: number): string => (value < 10 ? "0" + value : String(value))

const parseIso = (value: unknown): Date | null => {
  if (typeof value !== "string" || !value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** RFC 3339 → Asia/Shanghai「YYYY-MM-DD HH:mm」；缺失/非法 → 「—」 */
export const formatDateTime = (value: unknown): string => {
  const date = parseIso(value)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  return (
    parts.year +
    "-" +
    padTwo(parts.month) +
    "-" +
    padTwo(parts.day) +
    " " +
    padTwo(parts.hour) +
    ":" +
    padTwo(parts.minute)
  )
}

/** RFC 3339 → Asia/Shanghai「MM-DD HH:mm」（列表里省年份）；缺失 → 「—」 */
export const formatShortDateTime = (value: unknown): string => {
  const full = formatDateTime(value)
  return full === "—" ? full : full.slice(5)
}

/**
 * 会话列表时间：今天只给 HH:mm，今年给 MM-DD HH:mm，跨年给 YYYY-MM-DD。
 * now 可注入，便于测试固定口径。
 */
export const formatConversationTime = (value: unknown, now: Date = new Date()): string => {
  const date = parseIso(value)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  const current = shanghaiDateParts(now)
  const hhmm = padTwo(parts.hour) + ":" + padTwo(parts.minute)
  if (parts.year === current.year && parts.month === current.month && parts.day === current.day) {
    return hhmm
  }
  if (parts.year === current.year) return padTwo(parts.month) + "-" + padTwo(parts.day) + " " + hhmm
  return parts.year + "-" + padTwo(parts.month) + "-" + padTwo(parts.day)
}

/** 会话预览：折叠空白并截断（服务端私信预览最多 80 字，这里只做展示兜底） */
export const previewText = (value: unknown, maxLength = 80): string => {
  const text = String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
  if (!text) return ""
  if (text.length <= maxLength) return text
  return text.slice(0, maxLength) + "…"
}

/** 私信正文长度口径（契约：trim 后 1..2000） */
export const MESSAGE_MIN_LENGTH = 1
export const MESSAGE_MAX_LENGTH = 2000

/** 公告标题 / 正文字数上限（契约：title 1..200、content_md 1..200000） */
export const BULLETIN_TITLE_MAX = 200
export const BULLETIN_CONTENT_MAX = 200000
