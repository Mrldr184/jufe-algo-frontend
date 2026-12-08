/**
 * 首页 / 热力图卡的日期展示工具（PR2；不新增 src/utils/date.ts 导出，避免碰共享工具）。
 *
 * 全部按 Asia/Shanghai 口径（与 utils/date.ts 一致），禁止用 toLocaleString 让浏览器时区参与。
 */

import { DAY_MS, shanghaiDateParts } from "@/shared/utils/date"

const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))

/** 秒级时间戳 → MM-DD HH:mm（Asia/Shanghai）；0 / 非法值 → fallback */
export const formatMonthDayTime = (timestamp: unknown, fallback = "—"): string => {
  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback
  const parts = shanghaiDateParts(new Date(seconds * 1000))
  return `${padTwo(parts.month)}-${padTwo(parts.day)} ${padTwo(parts.hour)}:${padTwo(parts.minute)}`
}

/** 秒级时间戳 → MM-DD（Asia/Shanghai）；0 / 非法值 → fallback */
export const formatMonthDay = (timestamp: unknown, fallback = "—"): string => {
  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback
  const parts = shanghaiDateParts(new Date(seconds * 1000))
  return `${padTwo(parts.month)}-${padTwo(parts.day)}`
}

/** 秒级时间戳 → HH:mm（Asia/Shanghai）；0 / 非法值 → fallback */
export const formatHourMinute = (timestamp: unknown, fallback = "—"): string => {
  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || seconds <= 0) return fallback
  const parts = shanghaiDateParts(new Date(seconds * 1000))
  return `${padTwo(parts.hour)}:${padTwo(parts.minute)}`
}

/**
 * 比赛时间的相对展示（PR2 首页「近期比赛」）：
 * - 未来：今天 / 明天 / 后天 / 3 天后 + HH:mm；
 * - 其余（含已结束、超过 3 天、无时间）：MM-DD HH:mm / 「时间待定」。
 */
export const formatContestRelativeTime = (timestamp: unknown, now: Date = new Date()): string => {
  const seconds = Number(timestamp)
  if (!Number.isFinite(seconds) || seconds <= 0) return "时间待定"
  const target = new Date(seconds * 1000)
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

/** 计数展示：千分位；非法 / 负数回退 0 */
export const formatCount = (value: unknown): string => {
  const num = Number(value)
  if (!Number.isFinite(num) || num <= 0) return "0"
  return num.toLocaleString("zh-CN")
}

/** 百分比展示（首页战报条按 demo 保留 1 位小数）；分母 0 / 非法 → "—" */
export const formatRateOneDecimal = (part: unknown, total: unknown): string => {
  const numerator = Number(part)
  const denominator = Number(total)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return "—"
  return `${((numerator / denominator) * 100).toFixed(1)}%`
}
