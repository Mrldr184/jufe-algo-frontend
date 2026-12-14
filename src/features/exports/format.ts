/**
 * 导出任务展示口径（W5-11）。
 *
 * 后端时间字段是 RFC 3339 字符串；页面统一按 Asia/Shanghai 显示。
 * 状态：「过期」不是后端状态值，由 expires_at / 下载 410 推导。
 */
import { shanghaiDateParts } from "@/shared/utils/date"
import { formatBytes, toEpochSeconds } from "@/shared/utils/exportQuery"
import type { ExportJob, ExportJobStatus } from "./api"

export type ExportStatusTone = "ok" | "wait" | "none" | "bad"

export interface ExportStatusDisplay {
  text: string
  tone: ExportStatusTone
}

const TARGET_TYPE_TEXT: Record<string, string> = {
  USER: "我的记录",
  CLASS: "班级",
  TEAM: "团队",
  TASK: "作业/任务",
}

/** 目标类型中文名；未知值原样返回（不吞服务端新枚举） */
export const exportTargetTypeText = (type: unknown): string => {
  const key = typeof type === "string" ? type : ""
  return TARGET_TYPE_TEXT[key] ?? (key || "—")
}

/** 内层文件格式中文名 */
export const exportFormatText = (format: unknown): string => {
  if (format === "TXT") return "TXT（Tab 分隔）"
  if (format === "CSV") return "CSV"
  return typeof format === "string" ? format : "—"
}

const STATUS_DISPLAY: Record<ExportJobStatus, ExportStatusDisplay> = {
  QUEUED: { text: "排队中", tone: "wait" },
  RUNNING: { text: "生成中", tone: "wait" },
  SUCCEEDED: { text: "已完成", tone: "ok" },
  FAILED: { text: "失败", tone: "bad" },
}

/** 作业状态徽标文案 + 色调；expired=true 时展示「已过期」 */
export const exportStatusDisplay = (
  job: Pick<ExportJob, "status">,
  expired = false,
): ExportStatusDisplay => {
  if (expired) return { text: "已过期", tone: "none" }
  return STATUS_DISPLAY[job.status] ?? { text: job.status || "未知", tone: "none" }
}

/** QUEUED/RUNNING：需要自动轮询的状态 */
export const isActiveExportJob = (job: Pick<ExportJob, "status">): boolean =>
  job.status === "QUEUED" || job.status === "RUNNING"

/** 文件是否已过期（仅 SUCCEEDED 且 expires_at 已过；没有 expires_at 视为未知） */
export const isJobExpired = (
  job: Pick<ExportJob, "status" | "expires_at">,
  now: number = Date.now(),
): boolean => {
  if (job.status !== "SUCCEEDED") return false
  const expiresAt = toEpochSeconds(job.expires_at)
  return expiresAt > 0 && expiresAt * 1000 <= now
}

const padTwo = (value: number): string => (value < 10 ? "0" + value : String(value))

/** RFC 3339 / 秒级时间戳 → YYYY-MM-DD HH:mm（Asia/Shanghai）；缺失 → 「—」 */
export const formatExportTime = (value: unknown): string => {
  const seconds = toEpochSeconds(value)
  if (seconds <= 0) return "—"
  const parts = shanghaiDateParts(new Date(seconds * 1000))
  return `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)} ${padTwo(parts.hour)}:${padTwo(parts.minute)}`
}

/**
 * 行数 / 学生数：未完成（QUEUED/RUNNING）时后端字段恒为 0，展示「—」而不是 0；
 * FAILED 没有文件，同样不展示数字。
 */
export const exportMetricText = (job: Pick<ExportJob, "status">, value: unknown): string => {
  if (job.status !== "SUCCEEDED") return "—"
  const num = Number(value)
  return Number.isFinite(num) ? String(num) : "—"
}

/** 字节数：未完成不展示 0；格式化走 shared formatBytes（0/非法 → 「—」） */
export const exportBytesText = (job: Pick<ExportJob, "status">, value: unknown): string => {
  if (job.status !== "SUCCEEDED") return "—"
  return formatBytes(value)
}

/** 目标详情：USER 是本人；其余目标只有 ID（契约不返回目标名称） */
export const exportTargetDetail = (targetType: unknown, targetId: unknown): string => {
  if (targetType === "USER") return "本人"
  const id = typeof targetId === "string" ? targetId : ""
  return id ? "ID " + id : "—"
}
