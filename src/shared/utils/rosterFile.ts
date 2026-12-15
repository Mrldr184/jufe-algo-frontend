/**
 * 名单文件前端早校验（W2-18 / 《班级与名单》 #1）：
 * 只校验「大小 + 扩展名」，行数（≤2000）与内容由后端解析后报错（行号级）。
 * 上限与契约一致：5 MiB。
 */

export const ROSTER_MAX_BYTES = 5 * 1024 * 1024
export const ROSTER_ACCEPT = ".xlsx,.csv"
export const ROSTER_EXTENSIONS = [".xlsx", ".csv"] as const

export interface FileCheck {
  ok: boolean
  /** 不通过时的中文原因；通过为空串 */
  error: string
}

/** 校验名单文件（大小 ≤5MiB、扩展名 xlsx/csv）；空文件也拒绝 */
export const checkRosterFile = (
  file:
    | {
        name?: unknown
        size?: unknown
      }
    | null
    | undefined,
): FileCheck => {
  if (!file) return { ok: false, error: "请选择名单文件" }
  const name = typeof file.name === "string" ? file.name.trim() : ""
  const size = Number(file.size)
  if (!name) return { ok: false, error: "请选择名单文件" }
  const lower = name.toLowerCase()
  if (!ROSTER_EXTENSIONS.some((ext) => lower.endsWith(ext))) {
    return { ok: false, error: "只支持 .xlsx 或 .csv 文件" }
  }
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: "文件为空，请重新导出后上传" }
  }
  if (size > ROSTER_MAX_BYTES) {
    return { ok: false, error: "文件超过 5 MiB 上限，请拆分后上传" }
  }
  return { ok: true, error: "" }
}

/** 人类可读的文件大小（展示用） */
export const formatFileSize = (bytes: unknown): string => {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return "—"
  if (value < 1024) return value + " B"
  if (value < 1024 * 1024) return (value / 1024).toFixed(1) + " KiB"
  return (value / 1024 / 1024).toFixed(2) + " MiB"
}
