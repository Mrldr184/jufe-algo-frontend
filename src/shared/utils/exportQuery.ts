/**
 * 历史做题记录导出 · 前端纯函数。
 *
 * 口径来源：docs/教学组织与任务系统/03-历史做题记录导出设计.md、
 * 05-历史做题记录导出-实施规划.md。这里只做纯计算（参数、校验、
 * 文件名兜底、状态文案、字节格式化），不碰 DOM 与请求，便于 Vitest 覆盖。
 */

import { OJ_PLATFORM_CATALOG, type OjPlatformLegacyName } from "@/shared/oj/catalog"
import { DAY_MS, shanghaiDateParts } from "./date"

/** 导出范围：本人 / 指定学生（staff）/ 班级 / 队伍（staff） */
export type ExportScope = "self" | "user" | "class" | "team"

/** 导出格式：CSV（逗号）/ TXT（Tab 分隔，TSV 改名） */
export type ExportFormat = "csv" | "txt"

/** 异步任务状态（《代码怎么组织》）；「已过期」是前端展示态，不在后端状态机里 */
export type ExportJobStatus = "queued" | "running" | "success" | "failed"

/**
 * 导出旧契约仍要求 PascalCase 平台名：由平台目录的 legacyName 派生，顺序跟随目录，
 * 不再手写第二组（后端导出枚举若迁移到 UPPER_SNAKE 需另立契约迁移）。
 */
export type ExportPlatform = OjPlatformLegacyName

export const EXPORT_PLATFORMS: readonly ExportPlatform[] = OJ_PLATFORM_CATALOG.map(
  (item) => item.legacyName,
)

/** 时间快捷选项：全部历史是默认值（《代码怎么组织》）；自定义由弹窗用 datetime-local 提供 */
export type ExportTimeRange = "all" | "30d" | "90d" | "1y" | "custom"

/** 时间快捷 chip 的文案与取值（顺序即 UI 顺序） */
export const EXPORT_TIME_RANGES: Array<{ value: ExportTimeRange; label: string }> = [
  { value: "all", label: "全部历史" },
  { value: "30d", label: "近 30 天" },
  { value: "90d", label: "近 90 天" },
  { value: "1y", label: "近一年" },
  { value: "custom", label: "自定义" },
]

/** 导出范围文案（下载中心与弹窗共用，避免页面各写一份） */
export const EXPORT_SCOPE_LABELS: Record<ExportScope, string> = {
  self: "我的记录",
  user: "指定学生",
  class: "班级包",
  team: "队伍包",
}

/** 格式文案 */
export const EXPORT_FORMAT_LABELS: Record<ExportFormat, string> = {
  csv: "CSV",
  txt: "TXT（Tab 分隔）",
}

/**
 * 导出查询（GET /core/export/records 与 POST /core/export/job 共用）。
 * - scope=user 用 userId；scope=class/team 用 targetId（《代码怎么组织》）；
 * - from/to 都是 unix 秒，0 表示不传（from=0 全部历史、to=0 到现在）；
 * - platforms 空数组 = 全部平台；format 默认 csv。
 */
export interface ExportQuery {
  scope: ExportScope
  userId?: number
  targetId?: number
  from?: number
  to?: number
  platforms?: string[]
  onlyAc?: boolean
  format: ExportFormat
}

export interface ExportQueryValidation {
  ok: boolean
  message: string
}

const EXPORT_SCOPES: readonly ExportScope[] = ["self", "user", "class", "team"]

const DAY_SECONDS = DAY_MS / 1000

/** 是否 6 平台白名单内的稳定枚举 */
const isExportPlatform = (value: string): value is ExportPlatform =>
  (EXPORT_PLATFORMS as readonly string[]).includes(value)

/** 归一化平台多选：trim、去重、剔除非法值、按固定展示顺序排列 */
export const normalizeExportPlatforms = (platforms: unknown): ExportPlatform[] => {
  const list = Array.isArray(platforms) ? platforms : []
  const picked = new Set<string>()
  for (const item of list) {
    const key = String(item ?? "").trim()
    if (isExportPlatform(key)) picked.add(key)
  }
  return EXPORT_PLATFORMS.filter((platform) => picked.has(platform))
}

/**
 * 快捷时间范围 → [from, to] unix 秒；to=0 表示「到现在」（由后端补 now）。
 * 全部历史 = 0/0（不传参），与后端默认值一致。
 */
export const exportTimeRangeSeconds = (
  range: ExportTimeRange,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): { from: number; to: number } => {
  const now = Math.max(0, Math.floor(Number(nowSeconds) || 0))
  const days = range === "30d" ? 30 : range === "90d" ? 90 : range === "1y" ? 365 : 0
  if (days <= 0) return { from: 0, to: 0 }
  return { from: Math.max(0, now - days * DAY_SECONDS), to: 0 }
}

/**
 * 构造同步导出 GET /core/export/records 的 query 参数（《代码怎么组织》）。
 *
 * - 全部历史（from/to 均为 0）不传参，后端默认 from=0、to=now；
 * - 全选 6 平台不传 platforms（空=全部，避免 URL 冗余）；部分选中才传 CSV；
 * - onlyAc 仅在勾选时传 "true"；format 总是显式传，避免后端默认值漂移。
 */
export const buildExportParams = (query: ExportQuery): Record<string, string | number> => {
  const params: Record<string, string | number> = {
    scope: query.scope,
    format: query.format === "txt" ? "txt" : "csv",
  }
  const userId = Math.floor(Number(query.userId) || 0)
  if (query.scope === "user" && userId > 0) params.userId = userId
  const from = Math.max(0, Math.floor(Number(query.from) || 0))
  const to = Math.max(0, Math.floor(Number(query.to) || 0))
  if (from > 0) params.from = from
  if (to > 0) params.to = to
  const platforms = normalizeExportPlatforms(query.platforms)
  if (platforms.length > 0 && platforms.length < EXPORT_PLATFORMS.length) {
    params.platforms = platforms.join(",")
  }
  if (query.onlyAc) params.onlyAc = "true"
  return params
}

/**
 * 前端同构校验（设计稿 ：服务端仍兜底）：范围/目标/格式/平台白名单/时间窗。
 * 自定义时间的「两个输入框都必填」由弹窗另行校验（空输入会退化为 0=全部历史）。
 */
export const validateExportQuery = (
  query: ExportQuery,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): ExportQueryValidation => {
  const scope = String(query?.scope || "") as ExportScope
  if (!EXPORT_SCOPES.includes(scope)) return { ok: false, message: "导出范围不合法" }
  if (scope === "user" && Math.floor(Number(query.userId) || 0) <= 0) {
    return { ok: false, message: "请选择要导出的学生" }
  }
  if (scope === "class" && Math.floor(Number(query.targetId) || 0) <= 0) {
    return { ok: false, message: "缺少班级信息，请返回班级详情重试" }
  }
  if (scope === "team" && Math.floor(Number(query.targetId) || 0) <= 0) {
    return { ok: false, message: "缺少队伍信息，请返回团队详情重试" }
  }
  if (query.format !== "csv" && query.format !== "txt") {
    return { ok: false, message: "导出格式不合法" }
  }
  const rawPlatforms = Array.isArray(query.platforms) ? query.platforms : []
  const invalid = rawPlatforms
    .map((item) => String(item ?? "").trim())
    .filter((item) => item !== "" && !isExportPlatform(item))
  if (invalid.length > 0) {
    return { ok: false, message: "平台不合法：" + invalid.join("、") }
  }
  if (normalizeExportPlatforms(rawPlatforms).length === 0) {
    return { ok: false, message: "请至少选择一个平台" }
  }
  const now = Math.max(0, Math.floor(Number(nowSeconds) || 0))
  const from = Math.floor(Number(query.from) || 0)
  const to = Math.floor(Number(query.to) || 0)
  if (from < 0 || to < 0) return { ok: false, message: "时间范围不合法" }
  if (from > 0 && from > now + 60) {
    return { ok: false, message: "开始时间不能超过当前时间" }
  }
  if (to > 0 && to > now + 60) {
    return { ok: false, message: "结束时间不能超过当前时间" }
  }
  if (to > 0 && from >= to) {
    return { ok: false, message: "结束时间必须晚于开始时间" }
  }
  return { ok: true, message: "" }
}

const pad2 = (value: number): string => (value < 10 ? "0" + value : String(value))

/**
 * 兜底文件名：后端一定会给 Content-Disposition（学号-姓名.csv / 班级名-历史做题记录-YYYYMMDD.zip），
 * 这里只在前端拿不到响应头时用，日期按北京时间（《代码怎么组织》）。
 * 班级/队伍拿不到名称时统一回落「历史做题记录-YYYYMMDD.zip」（P2-9，与 《代码怎么组织》 对齐）。
 */
export const fallbackFilename = (
  scope: ExportScope,
  format: ExportFormat,
  now: Date = new Date(),
): string => {
  const parts = shanghaiDateParts(now)
  const stamp = String(parts.year) + pad2(parts.month) + pad2(parts.day)
  if (scope === "class" || scope === "team") return "历史做题记录-" + stamp + ".zip"
  const ext = format === "txt" ? "txt" : "csv"
  return "做题记录-" + stamp + "." + ext
}

/** 状态胶囊色调：与公共类 .st.ok/.st.wait/.st.bad/.st.none 一一对应 */
export type ExportStatusTone = "ok" | "wait" | "bad" | "none"

export interface ExportStatusDisplay {
  label: string
  tone: ExportStatusTone
}

const EXPORT_STATUS_DISPLAY: Record<ExportJobStatus, ExportStatusDisplay> = {
  queued: { label: "排队中", tone: "wait" },
  running: { label: "生成中", tone: "wait" },
  success: { label: "已完成", tone: "ok" },
  failed: { label: "失败", tone: "bad" },
}

/** 异步任务状态文案（《代码怎么组织》）：终态后到期展示「已过期」优先 */
export const formatExportStatus = (status: unknown, expired = false): ExportStatusDisplay => {
  if (expired) return { label: "已过期", tone: "none" }
  const key = String(status || "") as ExportJobStatus
  return EXPORT_STATUS_DISPLAY[key] || { label: "未知", tone: "none" }
}

/** 字节数格式化：0 / 非法值显示「—」；≥1024 进位并保留 1 位小数（去尾 .0） */
export const formatBytes = (bytes: unknown): string => {
  const value = Number(bytes)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const units = ["B", "KB", "MB", "GB"]
  let size = value
  let unit = 0
  while (size >= 1024 && unit < units.length - 1) {
    size = size / 1024
    unit += 1
  }
  const text =
    unit === 0
      ? String(Math.round(size))
      : (Math.round(size * 10) / 10).toFixed(1).replace(/\.0$/, "")
  return text + " " + units[unit]
}

/**
 * 后端时间字段归一：文档要求统一 unix 秒（《代码怎么组织》），但 Go 的 time.Time 可能
 * 直接序列化成 RFC3339 字符串；两种都兼容，非法值返回 0。
 */
export const toEpochSeconds = (value: unknown): number => {
  if (typeof value === "number") return Number.isFinite(value) ? Math.floor(value) : 0
  if (typeof value === "string") {
    const text = value.trim()
    if (!text) return 0
    if (/^\d+$/.test(text)) {
      const parsed = Number(text)
      return Number.isFinite(parsed) ? Math.floor(parsed) : 0
    }
    const parsed = Date.parse(text)
    return Number.isFinite(parsed) ? Math.floor(parsed / 1000) : 0
  }
  return 0
}
