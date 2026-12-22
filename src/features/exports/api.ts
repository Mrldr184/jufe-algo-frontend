/**
 * 导出作业传输层（W5-11 / EXP）。
 *
 * 契约（private.yaml exports 段）：
 * - GET  /api/export-jobs              我的导出任务列表（游标分页，不返回 total）
 * - POST /api/export-jobs              创建导出（202 + Location + Retry-After；**Idempotency-Key 必填**）
 * - GET  /api/export-jobs/{id}         作业详情（轮询；非本人 404）
 * - GET  /api/export-jobs/{id}/file    下载（200/206；未完成 409；过期 410；非本人 404）
 *
 * 本文件只做「调用生成客户端 + 归一成 {data, problem}」，不写页面展示文案。
 * 下载走生成客户端（parseAs: "blob"）→ a[download]；文件名优先取 Content-Disposition
 * 的 RFC 5987 filename*，解析失败回落 export-<id>.csv|txt|zip。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import { saveBlob } from "@/shared/utils/download"
import { nextCursorOf } from "@/shared/utils/cursor"
import { MAX_PAGE_FETCH } from "@/shared/utils/pagination"
import type { components, operations } from "@/api/gen/types"

export type ExportJob = components["schemas"]["ExportJob"]
export type ExportJobsPage = components["schemas"]["ExportJobsPage"]
export type ExportTargetType = components["schemas"]["ExportTargetType"]
export type ExportFormat = components["schemas"]["ExportFormat"]
export type ExportPackageFormat = components["schemas"]["ExportPackageFormat"]
export type ExportJobStatus = components["schemas"]["ExportJobStatus"]
export type ExportJobOptions = components["schemas"]["ExportJobOptions"]
export type ExportJobCreateRequest = components["schemas"]["ExportJobCreateRequest"]
export type ExportClass = components["schemas"]["Class"]
export type ExportTeam = components["schemas"]["Team"]
export type ExportTask = components["schemas"]["Task"]
export type Platform = components["schemas"]["Platform"]

/**
 * 导出弹窗打开时的预填选项：由调用页从自己的筛选带入（如提交页的平台/仅 AC）。
 * 只影响表单初值，不是契约字段——合同的导出选项仍是 only_ac / from_at / to_at / platforms。
 */
export interface ExportDialogDefaults {
  platforms?: Platform[]
  onlyAc?: boolean
}
export type ExportJobsQuery = NonNullable<operations["getExportJobs"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

export interface CreateExportResult extends ApiResult<ExportJob> {
  /** 建议轮询间隔（秒，取自响应头 Retry-After；缺失为 0） */
  retryAfter: number
  /** 作业地址（202 的 Location；缺失为空串） */
  location: string
}

export interface DownloadExportResult {
  /** 已触发浏览器保存（测试/happy-dom 无 createObjectURL 时为 false） */
  saved: boolean
  /** 未发请求（作业状态不是 SUCCEEDED） */
  skipped: boolean
  /** 实际写入 / 兜底的文件名 */
  filename: string
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

const retryAfterOf = (response: Response): number => {
  const parsed = Number(response.headers.get("retry-after"))
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0
}

/** 我的导出任务（只有本人；游标分页） */
export const listExportJobs = async (
  query: ExportJobsQuery = {},
): Promise<ApiResult<ExportJobsPage>> => {
  const { data, response } = await client.GET("/api/export-jobs", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 导出作业详情（轮询 / 按 id 刷新单行） */
export const getExportJob = async (id: string): Promise<ApiResult<ExportJob>> => {
  const { data, response } = await client.GET("/api/export-jobs/{id}", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 创建导出作业（202）。
 * Idempotency-Key 由调用方持有：同一个表单的失败重试必须复用；成功后由调用方清空。
 */
export const createExportJob = async (
  body: ExportJobCreateRequest,
  idempotencyKey: string,
): Promise<CreateExportResult> => {
  const { data, response } = await client.POST("/api/export-jobs", {
    params: {
      header: {
        "X-CSRF-Token": currentCsrfToken(),
        "Idempotency-Key": idempotencyKey,
      },
    },
    body,
  })
  const problem = problemOf(response, data)
  const retryAfter = retryAfterOf(response)
  const location = response.headers.get("location") || ""
  if (problem || !data) {
    return {
      data: null,
      problem: problem ?? toProblem(data, response.status),
      retryAfter,
      location,
    }
  }
  return { data, problem: null, retryAfter, location }
}

export const EXPORT_CLASS_PAGE_SIZE = 100

const partialClassesError = (detail: string): Problem => toProblem({ detail }, 502)

/**
 * 导出目标为班级时的全量可选项。班级目录已是真实 keyset 分页，不能只取第一页。
 * 中途失败/下一页缺失/游标重复/超过页数上限时保留已经拿到的班级并返回错误，
 * 由下拉显示已取选项与重试入口；不把残缺列表伪装成完整成功。
 */
export const listExportClasses = async (
  limit = EXPORT_CLASS_PAGE_SIZE,
): Promise<ApiResult<ExportClass[]>> => {
  const pageSize = Number.isFinite(limit)
    ? Math.min(EXPORT_CLASS_PAGE_SIZE, Math.max(1, Math.trunc(limit)))
    : EXPORT_CLASS_PAGE_SIZE
  const classes: ExportClass[] = []
  const seenIds = new Set<string>()
  const seenCursors = new Set<string>()
  let cursor: string | undefined

  for (let page = 0; page < MAX_PAGE_FETCH; page += 1) {
    if (cursor) {
      if (seenCursors.has(cursor)) {
        return {
          data: classes,
          problem: partialClassesError("班级列表翻页信息异常，已保留已加载的班级，请重试。"),
        }
      }
      seenCursors.add(cursor)
    }
    const { data, response } = await client.GET("/api/classes", {
      params: { query: { limit: pageSize, ...(cursor ? { cursor } : {}) } },
    })
    const problem = problemOf(response, data)
    if (problem || !data) {
      return { data: classes, problem: problem ?? toProblem(data, response.status) }
    }
    for (const item of data.items ?? []) {
      if (seenIds.has(item.id)) continue
      seenIds.add(item.id)
      classes.push(item)
    }
    if (!data.next) return ok(classes)
    const nextCursor = nextCursorOf(data)
    if (!nextCursor) {
      return {
        data: classes,
        problem: partialClassesError("班级列表翻页信息不完整，已保留已加载的班级，请重试。"),
      }
    }
    cursor = nextCursor
  }

  return {
    data: classes,
    problem: partialClassesError(
      "班级数量超过单次可加载的 " + MAX_PAGE_FETCH + " 页，已保留已加载的班级，请稍后重试。",
    ),
  }
}

/** 兜底文件名：ZIP 包 / 单文件的 CSV、TXT（后端一定给 Content-Disposition，这里只兜底） */
export const fallbackExportFilename = (
  id: string,
  packageFormat: ExportPackageFormat,
  format: ExportFormat,
): string => {
  if (packageFormat === "ZIP") return `export-${id}.zip`
  return `export-${id}.${format === "TXT" ? "txt" : "csv"}`
}

const decodeExtended = (raw: string): string => {
  try {
    return decodeURIComponent(raw)
  } catch {
    return ""
  }
}

/**
 * Content-Disposition 文件名解析（RFC 6266 / RFC 5987）。
 * 优先 filename*=UTF-8''...（中文正常）；解析失败/缺失回落 fallback。
 */
export const exportFilenameFromDisposition = (
  header: string | null | undefined,
  fallback: string,
): string => {
  if (typeof header !== "string" || !header.trim()) return fallback

  const extended = /filename\*\s*=\s*([^']*)'[^']*'([^;]*)/i.exec(header)
  if (extended?.[2]) {
    const raw = extended[2].trim().replace(/^"|"$/g, "").trim()
    const decoded = decodeExtended(raw)
    if (decoded) return decoded
  }

  const quoted = /(?:^|;)\s*filename\s*=\s*"([^"]*)"/i.exec(header)
  const plain = quoted?.[1] ?? /(?:^|;)\s*filename\s*=\s*([^;]+)/i.exec(header)?.[1]?.trim()
  if (plain) return plain
  return fallback
}

/**
 * 下载导出文件。
 * 防御点：status 不是 SUCCEEDED 时**不发行请求**（页面只在 downloadable 时展示按钮，
 * 这里再兜一层，避免 409/410 的无效往返）。
 */
export const downloadExportJobFile = async (job: ExportJob): Promise<DownloadExportResult> => {
  const fallback = fallbackExportFilename(job.id, job.package_format, job.format)
  if (job.status !== "SUCCEEDED") {
    return { saved: false, skipped: true, filename: fallback, problem: null }
  }

  const { data, response } = await client.GET("/api/export-jobs/{id}/file", {
    params: { path: { id: job.id } },
    parseAs: "blob",
  })
  const problem = problemOf(response, data)
  if (problem) return { saved: false, skipped: false, filename: fallback, problem }
  if (!data) {
    return {
      saved: false,
      skipped: false,
      filename: fallback,
      problem: toProblem(null, response.status),
    }
  }

  const filename = exportFilenameFromDisposition(
    response.headers.get("content-disposition"),
    fallback,
  )
  const saved = saveBlob(data as unknown as Blob, filename)
  return { saved, skipped: false, filename, problem: null }
}

/** 生成一次幂等键（crypto.randomUUID；环境缺失时用随机串兜底，字符集符合契约 8..128） */
export const createIdempotencyKey = (): string => {
  const cryptoApi = typeof crypto !== "undefined" ? crypto : undefined
  if (cryptoApi && typeof cryptoApi.randomUUID === "function") {
    return "export-" + cryptoApi.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (cryptoApi && typeof cryptoApi.getRandomValues === "function") {
    cryptoApi.getRandomValues(bytes)
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256)
    }
  }
  return "export-" + Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
}
/** 导出目标为团队时的可选项（GET /api/teams?status=ACTIVE；只有 staff 能创建团队导出） */
export const listExportTeams = async (limit = 50): Promise<ApiResult<ExportTeam[]>> => {
  const { data, response } = await client.GET("/api/teams", {
    params: { query: { limit, status: "ACTIVE" } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data.items ?? [])
}

/** 导出目标为任务时的可选项（GET /api/tasks?status=ALL；管理员/教师/助教可导出） */
export const listExportTasks = async (limit = 50): Promise<ApiResult<ExportTask[]>> => {
  const { data, response } = await client.GET("/api/tasks", {
    params: { query: { limit, status: "ALL" } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data.items ?? [])
}
