/**
 * 首页 / 热力图卡的日期展示工具（PR2；复用 src/shared/utils/date.ts，不在其中新增导出，避免碰共享工具）。
 *
 * 全部按 Asia/Shanghai 口径（与 utils/date.ts 一致），禁止用 toLocaleString 让浏览器时区参与。
 *
 * 入参口径（新契约见 src/api/gen/types.ts）：后端时间字段是 RFC3339 字符串
 * （如 `2026-12-09T10:00:00Z`，Format: date-time），旧接口给的是秒级时间戳数字/数字串。
 * 统一由 `toShanghaiDate` 解析，格式化函数不再各自 `Number(timestamp)`，否则 RFC3339 字符串
 * 会全部落到 fallback（表现为时间列恒为「—」）。
 */

import { DAY_MS, formatShanghaiDate, shanghaiDateParts } from "@/shared/utils/date"

const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))

/** 纯数字串（兼容旧接口把秒级时间戳序列化成 `"1765238400"` 的形态） */
const PURE_NUMBER_TEXT = /^\d+(?:\.\d+)?$/

/** 大于该阈值按毫秒级时间戳处理：秒级时间戳要走到公元 33658 年才会超过 1e12 */
const MILLIS_THRESHOLD = 1e12

/** 数字口径：有限且 > 0 才算有效时间；> 1e12 视为毫秒，否则视为秒级时间戳 */
const fromEpochNumber = (value: number): Date | null => {
  if (!Number.isFinite(value) || value <= 0) return null
  return new Date(value > MILLIS_THRESHOLD ? value : value * 1000)
}

/**
 * 单一时间解析入口：把接口返回的未知值解析成 `Date`（绝对时间），非法值返回 `null`。
 * - string：先 trim；空串 → null；纯数字串按秒级时间戳；否则按 `new Date(s)`（RFC3339），
 *   Invalid Date → null；
 * - number：有限且 > 0 视为秒级时间戳，> 1e12 视为毫秒级时间戳；
 * - null / undefined / boolean / 其他对象 → null。
 *
 * 时区不在这一步换算：后续统一交给 `shanghaiDateParts` 输出 Asia/Shanghai 口径。
 */
export const toShanghaiDate = (input: unknown): Date | null => {
  if (typeof input === "number") return fromEpochNumber(input)
  if (typeof input === "string") {
    const text = input.trim()
    if (!text) return null
    if (PURE_NUMBER_TEXT.test(text)) return fromEpochNumber(Number(text))
    const parsed = new Date(text)
    return Number.isFinite(parsed.getTime()) ? parsed : null
  }
  return null
}

/** RFC3339 字符串 / 秒级时间戳 → MM-DD HH:mm（Asia/Shanghai）；0 / 非法值 → fallback */
export const formatMonthDayTime = (timestamp: unknown, fallback = "—"): string => {
  const date = toShanghaiDate(timestamp)
  if (!date) return fallback
  const parts = shanghaiDateParts(date)
  return `${padTwo(parts.month)}-${padTwo(parts.day)} ${padTwo(parts.hour)}:${padTwo(parts.minute)}`
}

/** RFC3339 字符串 / 秒级时间戳 → YYYY-MM-DD（Asia/Shanghai）；0 / 非法值 → fallback */
export const formatDate = (timestamp: unknown, fallback = "—"): string => {
  const date = toShanghaiDate(timestamp)
  if (!date) return fallback
  return formatShanghaiDate(date)
}

/** RFC3339 字符串 / 秒级时间戳 → MM-DD（Asia/Shanghai）；0 / 非法值 → fallback */
export const formatMonthDay = (timestamp: unknown, fallback = "—"): string => {
  const date = toShanghaiDate(timestamp)
  if (!date) return fallback
  const parts = shanghaiDateParts(date)
  return `${padTwo(parts.month)}-${padTwo(parts.day)}`
}

/** RFC3339 字符串 / 秒级时间戳 → HH:mm（Asia/Shanghai）；0 / 非法值 → fallback */
export const formatHourMinute = (timestamp: unknown, fallback = "—"): string => {
  const date = toShanghaiDate(timestamp)
  if (!date) return fallback
  const parts = shanghaiDateParts(date)
  return `${padTwo(parts.hour)}:${padTwo(parts.minute)}`
}

/**
 * 比赛时间的相对展示（PR2 首页「近期比赛」）：
 * - 未来：今天 / 明天 / 后天 / 3 天后 + HH:mm；
 * - 其余（含已结束、超过 3 天、无时间）：MM-DD HH:mm / 「时间待定」。
 */
export const formatContestRelativeTime = (timestamp: unknown, now: Date = new Date()): string => {
  const target = toShanghaiDate(timestamp)
  if (!target) return "时间待定"
  const targetParts = shanghaiDateParts(target)
  const nowParts = shanghaiDateParts(now)
  const hhmm = `${padTwo(targetParts.hour)}:${padTwo(targetParts.minute)}`
  const targetDayMs = Date.UTC(targetParts.year, targetParts.month - 1, targetParts.day)
  const nowDayMs = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day)
  const diffDays = Math.round((targetDayMs - nowDayMs) / DAY_MS)
  if (target.getTime() > now.getTime()) {
    if (diffDays === 0) return `今天 ${hhmm}`
    if (diffDays === 1) return `明天 ${hhmm}`
    if (diffDays === 2) return `后天 ${hhmm}`
    // demo 口径：3~14 天用「N 天后」，更远回退到 MM-DD HH:mm
    if (diffDays >= 3 && diffDays <= 14) return `${diffDays} 天后 ${hhmm}`
  }
  return `${padTwo(targetParts.month)}-${padTwo(targetParts.day)} ${hhmm}`
}

/**
 * 计数展示：千分位；非法 / 负数回退 0。
 *
 * 只给「契约必填、一定有值」的计数用（例如点赞数）。可能缺失的字段用
 * nullableCountText：那边 null → 「—」，与这里的 0 是两件事。
 */
export const formatCount = (value: unknown): string => {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return "0"
  return num.toLocaleString("zh-CN")
}
