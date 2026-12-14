/**
 * 「不可用 / 未知」的统一展示口径（全站唯一真相源）。
 *
 * 背景：契约用 **null + availability** 表达「该平台/该维度不提供数据」，
 * 这和「数值真的是 0」是两件事。前端任何地方都不许把 null 兜底成 0
 * （0 表示"真的没有做题"，null 表示"没有这项数据"）。
 *
 * 用量最大的三处：力扣无提交流水（仅汇总）、比赛官方名次不可得、排行榜周增量缺失。
 */

/** 不可用/未知的占位符 */
export const UNAVAILABLE_TEXT = "—"

/** 「只有生涯汇总、没有流水/明细」的显式文案（不要写成 0 或 —） */
export const AGGREGATE_ONLY_TEXT = "仅汇总"

/** null/undefined → 「—」；其余转字符串（0 仍然是 "0"） */
export const nullableText = (value: unknown): string => {
  if (value === null || value === undefined) return UNAVAILABLE_TEXT
  if (typeof value === "number" && !Number.isFinite(value)) return UNAVAILABLE_TEXT
  return String(value)
}

/**
 * 可空计数 → 展示文本；null/undefined/非有限数 → 「—」（绝不 0）。
 *
 * 全站计数只有这一套口径：真数值统一加千分位（1,234），0 显示 "0"；
 * 可空字段一律用它，别先 Number() 再传进来 —— Number(null) === 0，判空就废了。
 * teamNumberText（团队统计，允许 1 位小数）与 datetime 的 formatCount（必填计数）
 * 沿用同一套分隔符。
 */
export const nullableCountText = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return UNAVAILABLE_TEXT
  const num = Number(value)
  if (Number.isFinite(num)) return num.toLocaleString("zh-CN")
  return UNAVAILABLE_TEXT
}

/**
 * 可空百分比 → 展示文本（1 位小数 + %）。
 *
 * null/undefined/非有限数 → 「—」。传入前先判空：Number(null) === 0 会把
 * 「没有这项数据」渲染成「0.0%」。分母为 0 由调用方先换成 null（没有可统计对象）。
 */
export const nullablePercentText = (value: number | null | undefined): string => {
  if (value === null || value === undefined) return UNAVAILABLE_TEXT
  const num = Number(value)
  if (Number.isFinite(num)) return num.toFixed(1) + "%"
  return UNAVAILABLE_TEXT
}

/**
 * 「官方名次」类字段：null 表示平台不提供官方名次 → 「—」；
 * 只有真的拿到名次才显示数字（第 1 名显示 1，不是 0）。
 */
export const officialRankText = (rank: number | null | undefined): string => nullableCountText(rank)
