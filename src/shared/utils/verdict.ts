/**
 * OJ 提交状态（verdict）统一判定工具（BIZ-01）。
 *
 * 后端自 1A 批起已把六平台状态统一归一化为 `verdict = "AC"`；
 * 这里额外保留 CodeForces 历史 `OK`、AtCoder `Accepted` 以及中文旧值的兼容，
 * 前端禁止再各自实现 "是否 AC" 判断。
 */

/** 完全匹配即视为 AC（已统一小写、去空白） */
const ACCEPTED_EXACT = new Set(["ac", "ok", "accepted", "答案正确", "通过"])

/** 以 accepted 开头视为 AC（兼容 "Accepted (AC)" 等带后缀旧格式），避免误判 "unaccepted" */
const ACCEPTED_PREFIXES = ["accepted"]

/** 包含这些中文关键字视为 AC（兼容洛谷等旧中文状态） */
const ACCEPTED_KEYWORDS = ["答案正确", "通过"]

/**
 * 判定提交状态是否为通过（AC）。
 * 空值、非字符串状态一律返回 false，避免把 undefined 误判成通过。
 */
export const isAcceptedStatus = (status: unknown): boolean => {
  if (status === null || status === undefined) return false
  const normalized = String(status).trim().toLowerCase()
  if (!normalized) return false
  if (ACCEPTED_EXACT.has(normalized)) return true
  if (ACCEPTED_PREFIXES.some((prefix) => normalized.startsWith(prefix))) return true
  return ACCEPTED_KEYWORDS.some((keyword) => normalized.includes(keyword))
}
