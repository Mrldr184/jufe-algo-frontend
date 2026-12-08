/**
 * 平台键名展示工具。
 *
 * 后端口径里的平台键名是英文（AtCoder/LuoGu/LeetCode...），但学生端所有文案
 * 必须显示中文（洛谷、力扣……）。这里作为全站唯一真相源，避免各页面各写一份
 * 映射后逐渐漂移（历史问题 F4/F5：训练周报、近期动态里露出英文 LeetCode）。
 */

/** 平台键名 → 中文展示名 */
export const PLATFORM_LABELS: Record<string, string> = {
  AtCoder: "AtCoder",
  NowCoder: "牛客",
  LuoGu: "洛谷",
  CodeForces: "CodeForces",
  QOJ: "QOJ",
  LeetCode: "力扣",
}

/**
 * 取平台中文展示名：已知平台返回中文，未知平台原样返回。
 * 空值返回空串，调用方可用 getPlatformLabel(p) || p 做兜底。
 */
export const getPlatformLabel = (platform?: string | null): string => {
  const key = typeof platform === "string" ? platform.trim() : ""
  if (!key) return ""
  return PLATFORM_LABELS[key] || key
}
/** 展示顺序（与 demo 一致）：AtCoder / CodeForces / 牛客 / 洛谷 / 力扣 / QOJ */
export const PLATFORM_ORDER = [
  "AtCoder",
  "CodeForces",
  "NowCoder",
  "LuoGu",
  "LeetCode",
  "QOJ",
] as const

/** 平台品牌色 CSS 变量名：颜色只在 theme.css 里定义，页面禁止写死 hex */
const PLATFORM_COLOR_VARS: Record<string, string> = {
  AtCoder: "var(--oj-atcoder)",
  CodeForces: "var(--oj-codeforces)",
  NowCoder: "var(--oj-nowcoder)",
  LuoGu: "var(--oj-luogu)",
  LeetCode: "var(--oj-leetcode)",
  QOJ: "var(--oj-qoj)",
}

/** 取平台品牌色 CSS 变量表达式；未知平台回退到中性色变量 */
export const getPlatformColorVar = (platform?: string | null): string => {
  const key = typeof platform === "string" ? platform.trim() : ""
  return PLATFORM_COLOR_VARS[key] || "var(--ink-3)"
}
