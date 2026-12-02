/**
 * 个人主页统计展示的安全数值换算（BIZ-07）。
 *
 * 除零、NaN、Infinity 一律换算成安全值或占位符，页面不再出现 NaN / Infinity；
 * 有效数据仍按旧格式展示（整数原样、小数两位），保证视觉外观不变。
 */

/** 安全平均值：总数非法或为 0 时返回 0。 */
export const safeAverage = (total: number, count: number): number => {
  const value = Number(total)
  const divisor = Number(count)
  if (!Number.isFinite(value) || !Number.isFinite(divisor) || divisor <= 0) return 0
  const result = value / divisor
  return Number.isFinite(result) ? result : 0
}

/** 安全百分比（不钳制范围）：分子分母非法或分母 <= 0 时返回 0。 */
export const safePercentage = (part: number, total: number): number => {
  const numerator = Number(part)
  const denominator = Number(total)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0
  const result = (numerator / denominator) * 100
  return Number.isFinite(result) ? result : 0
}

/** 条形图占比（0~100）：分母非法或 <= 0 时返回 0，避免 width/left 出现 NaN。 */
export const percentOf = (part: number, total: number): number => {
  const numerator = Number(part)
  const denominator = Number(total)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return 0
  const result = (numerator / denominator) * 100
  return Number.isFinite(result) ? result : 0
}

/**
 * 百分比数值（BIZ-07）：分母非法/≤0 时返回 NaN，交由 formatStatValue/formatAverage 显示 "—"，
 * 避免“0 提交用户”的 AC 率被误显示为 0。
 */
export const percentageOrNaN = (part: number, total: number): number => {
  const numerator = Number(part)
  const denominator = Number(total)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return Number.NaN
  }
  const result = (numerator / denominator) * 100
  return Number.isFinite(result) ? result : Number.NaN
}

/**
 * 进度条百分比（0~100，最小 min 保证可见）：分母非法/≤0 时回退到 min，
 * 替代 Math.round((a / b) * 100) 在 b=0 时产生 NaN（BIZ-07）。
 */
export const progressPercent = (part: number, total: number, min = 8): number => {
  const value = percentOf(part, total)
  return Math.max(min, Math.min(100, Math.round(value)))
}

/** 统计值展示：非有限数显示 "—"；整数原样，小数保留两位（与旧模板一致）。 */
export const formatStatValue = (value: number): string => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return "—"
  return Number.isInteger(parsed) ? String(parsed) : parsed.toFixed(2)
}

/** 平均值展示：非法/除零显示 "—"，其余保留两位。 */
export const formatAverage = (value: number): string => {
  const parsed = Number(value)
  if (!Number.isFinite(parsed)) return "—"
  return parsed.toFixed(2)
}
