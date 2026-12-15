/**
 * 系统配置值的纯函数工具（JSON 语法 / 内容形状 / 已知键判断）。
 *
 * 契约（W5-08 / private.yaml）：
 * - value 必须是 JSON **对象**（标量 / 数组 / null -> 400）；
 * - register.invite_code.teacher 必须**恰好**为 {salt, hash}：
 *   salt 为偶数长度十六进制、hash 为 64 位十六进制；否则 422。
 * 前端只做「提前拦一道」，最终仍以后端校验为准。
 */

/** 已知的教师邀请码键（《用户与登录》） */
export const TEACHER_INVITE_KEY = "register.invite_code.teacher"

const KNOWN_KEYS = new Set<string>([TEACHER_INVITE_KEY])

/** 是否已知键（已知键有结构约束，编辑时显示结构提示） */
export const isKnownSystemConfigKey = (key: string): boolean => KNOWN_KEYS.has(key)

export interface ConfigDraftParse {
  /** 解析成功且是 JSON 对象时的值；失败为 null */
  value: Record<string, unknown> | null
  /** 失败原因（已是可以直接展示的中文）；成功为空串 */
  error: string
}

/** 解析编辑器文本：必须是合法 JSON 且为对象 */
export const parseConfigDraft = (text: string): ConfigDraftParse => {
  const trimmed = text.trim()
  if (!trimmed) return { value: null, error: "配置值不能为空（空对象请填 {}）" }
  let parsed: unknown
  try {
    parsed = JSON.parse(trimmed)
  } catch (error) {
    const detail = error instanceof Error ? error.message : "无法解析"
    return { value: null, error: `JSON 语法错误：${detail}` }
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
    return { value: null, error: "配置值必须是 JSON 对象（不能是标量、数组或 null）" }
  }
  return { value: parsed as Record<string, unknown>, error: "" }
}

const HEX_EVEN = /^(?:[0-9a-f]{2})+$/i
const HEX_64 = /^[0-9a-f]{64}$/i

/**
 * 按 key 做结构校验（与后端同口径的最小子集）：
 * 返回空串表示通过；否则返回可直接展示的中文原因。
 */
export const validateSystemConfigValue = (key: string, value: Record<string, unknown>): string => {
  if (key !== TEACHER_INVITE_KEY) return ""
  const extra = Object.keys(value).filter((field) => field !== "salt" && field !== "hash")
  if (extra.length) return `该键只允许 salt 与 hash 两个字段（多余：${extra.join("、")}）`
  const salt = value.salt
  if (typeof salt !== "string" || !salt) return "salt 必须是非空的偶数长度十六进制字符串"
  if (!HEX_EVEN.test(salt)) return "salt 必须是偶数长度的十六进制字符串"
  const hash = value.hash
  if (typeof hash !== "string" || !HEX_64.test(hash)) return "hash 必须是 64 位十六进制字符串"
  return ""
}

/** JSON 值 → 编辑器文本（2 空格缩进；非对象回退成 {}） */
export const prettyConfigValue = (value: unknown): string => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return "{}"
  return JSON.stringify(value, null, 2) ?? "{}"
}
