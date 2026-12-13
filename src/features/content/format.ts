/**
 * 内容域展示口径（公告）。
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

/** 公告标题 / 正文字数上限（契约：title 1..200、content_md 1..200000） */
export const BULLETIN_TITLE_MAX = 200
export const BULLETIN_CONTENT_MAX = 200000
