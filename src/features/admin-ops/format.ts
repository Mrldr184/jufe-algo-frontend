/**
 * 后台审计页的展示工具（Asia/Shanghai 口径，不依赖运行环境时区）。
 *
 * 生成契约里的时间是 RFC 3339 字符串；列表与抽屉统一显示到秒，便于与后端日志对账。
 */
import { SHANGHAI_OFFSET_MS, shanghaiDateParts } from "@/shared/utils/date"
import { userRoleLabel } from "@/shared/utils/role"
import type { OperationLog } from "./api"

const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))

/** RFC 3339 → YYYY-MM-DD HH:mm:ss（Asia/Shanghai）；空值/非法值 →「—」 */
export const formatAuditTime = (input: unknown): string => {
  if (typeof input !== "string" || !input) return "—"
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return "—"
  const parts = shanghaiDateParts(date)
  const seconds = new Date(date.getTime() + SHANGHAI_OFFSET_MS).getUTCSeconds()
  return (
    `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)} ` +
    `${padTwo(parts.hour)}:${padTwo(parts.minute)}:${padTwo(seconds)}`
  )
}

/**
 * datetime-local 输入值（本地时区）→ RFC 3339（UTC，带 Z）。
 * 空值/非法值返回空串（调用方据此不拼 query）。
 */
export const toRfc3339 = (input: string): string => {
  const value = input.trim()
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toISOString()
}

/** UUID 缩略展示（前 8 位 + 省略号）；非 UUID（业务键等）原样返回 */
export const shortId = (value: unknown): string => {
  const text = typeof value === "string" ? value : ""
  if (!text) return ""
  return /^[0-9a-f]{8}-[0-9a-f]{4}/i.test(text) ? `${text.slice(0, 8)}…` : text
}

/** 操作者展示名：优先姓名快照；系统 / 匿名动作显示「系统」 */
export const actorName = (log: OperationLog): string => {
  if (log.actor_name) return log.actor_name
  if (log.actor_id) return shortId(log.actor_id)
  return "系统"
}

/** 操作者角色徽标文案：快照角色为空表示系统任务 */
export const actorRoleLabel = (log: OperationLog): string =>
  log.actor_role ? userRoleLabel(log.actor_role) : "系统"

const TARGET_TYPE_TEXT: Record<string, string> = {
  user: "用户",
  class: "班级",
  team: "团队",
  task: "作业/任务",
  export_job: "导出作业",
  system_config: "系统配置",
}

/** 目标类型 → 中文；未知类型原样返回（不吞后端新增类型） */
export const targetTypeText = (type: unknown): string => {
  const key = typeof type === "string" ? type : ""
  return TARGET_TYPE_TEXT[key] ?? key
}

/** 目标列：目标类型 · target_id（UUID 缩略）；都没有 →「—」 */
export const targetText = (log: OperationLog): string => {
  const type = targetTypeText(log.target_type)
  const id = shortId(log.target_id)
  if (type && id) return `${type} · ${id}`
  return type || id || "—"
}

/** 目标列的 title（全文，不缩略） */
export const targetTitle = (log: OperationLog): string => {
  const type = targetTypeText(log.target_type)
  const id = log.target_id ?? ""
  if (type && id) return `${type} · ${id}`
  return type || id || "—"
}

/** detail 的键值对（detail 契约上是 JSON 对象；异常形状按空处理） */
export const detailEntries = (log: OperationLog | null): [string, unknown][] => {
  const detail = log?.detail
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return []
  return Object.entries(detail)
}

/** detail 的单个值展示：字符串原样；对象/数组缩进展开；null 显示 null */
export const formatDetailValue = (value: unknown): string => {
  if (typeof value === "string") return value
  if (value === null) return "null"
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  try {
    return JSON.stringify(value, null, 2) ?? "—"
  } catch {
    return "—"
  }
}
