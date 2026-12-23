/**
 * 后台名单导入的传输层：上传即导入（multipart）+ 导入日志列表 + 模板下载。
 *
 * - 导入：POST /api/roster-imports（multipart kind + source + file）→ 201 返回 RosterImport（计数）；
 *   解析/行校验失败返回 422，同时后端留一条 FAILED 日志，失败响应本身不带日志 id。
 * - 日志：GET /api/roster-imports（游标分页 + kind/status 过滤）。
 * - 模板：GET /api/roster-templates?kind=（xlsx，RFC 6266 附件名）。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"
import { nextCursorOf } from "@/shared/utils/cursor"
import { filenameFromContentDisposition, saveBlob } from "@/shared/utils/download"

export type RosterImport = components["schemas"]["RosterImport"]
export type RosterImportsPage = components["schemas"]["RosterImportsPage"]
export type RosterKind = components["schemas"]["RosterKind"]
export type RosterSource = components["schemas"]["RosterSource"]
export type RosterQuery = NonNullable<operations["getRosterImports"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
  /** 请求被调用方取消（AbortController）：既不是成功也不是业务错误，调用方不提示错误 */
  aborted?: boolean
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })
const aborted = <T>(): ApiResult<T> => ({ data: null, problem: null, aborted: true })

/** CSRF 双提交令牌头（写请求必填；上传走 multipart，单独内联） */
const csrf = (): { header: { "X-CSRF-Token": string } } => ({
  header: { "X-CSRF-Token": currentCsrfToken() },
})

/** 导入日志列表（kind/status 过滤 + 游标分页） */
export const listRosterImports = async (
  query: RosterQuery,
): Promise<ApiResult<RosterImportsPage>> => {
  const { data, response } = await client.GET("/api/roster-imports", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 导入名单（上传即写入）。
 * 前端只做大小与扩展名早校验；行数、表头、重复学号由后端整份校验（422 含文件名+行号）。
 *
 * signal 由调用方传入：取消时 fetch 直接 reject（没有响应），这里归一成 aborted，
 * 不伪装成业务错误 —— 服务端可能已经把这一批写完了，界面要提示刷新日志确认。
 */
export const uploadRoster = async (
  kind: RosterKind,
  source: RosterSource,
  file: File,
  signal?: AbortSignal,
): Promise<ApiResult<RosterImport>> => {
  const form = new FormData()
  form.append("kind", kind)
  form.append("source", source)
  form.append("file", file)
  try {
    const { data, response } = await client.POST("/api/roster-imports", {
      // openapi-fetch 对 FormData 原样透传（不设 Content-Type，浏览器自动带 boundary）
      body: form as unknown as components["schemas"]["RosterImportCreateRequest"],
      bodySerializer: () => form,
      params: { header: { "X-CSRF-Token": currentCsrfToken() } },
      ...(signal ? { signal } : {}),
    })
    const problem = problemOf(response, data)
    if (problem || !data) return fail(problem ?? toProblem(data, response.status))
    return ok(data)
  } catch (error) {
    if (signal?.aborted || isAbortError(error)) return aborted()
    // 断网 / 连接被重置：没有响应可解析，给一条可读的网络错误
    return fail(toProblem({ detail: "网络中断，请求没有发出，请重试。" }, 0))
  }
}

/** fetch 被取消时抛 DOMException(name=AbortError)；不同环境也可能是普通 Error */
const isAbortError = (error: unknown): boolean =>
  error instanceof Error && (error.name === "AbortError" || error.message.includes("aborted"))

/** 新增一个名单学生（POST /api/roster-students）。重复学号 409，班级缺失/类型不符 422，学号格式 400。 */
export const createRosterStudent = async (
  body: RosterStudentCreateRequest,
): Promise<ApiResult<RosterStudent>> => {
  const { data, response } = await client.POST("/api/roster-students", {
    params: csrf(),
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 下载名单模板（xlsx）。
 * 返回 true 表示已触发下载；false 表示当前环境不支持（测试/happy-dom）。
 */
export const downloadRosterTemplate = async (kind: RosterKind): Promise<ApiResult<true>> => {
  const { data, response } = await client.GET("/api/roster-templates", {
    params: { query: { kind } },
    parseAs: "blob",
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  const filename = filenameFromContentDisposition(
    response.headers.get("content-disposition"),
    "roster-" + kind.toLowerCase() + ".xlsx",
  )
  saveBlob(data as unknown as Blob, filename)
  return ok(true)
}

// ── 名单学生（名单管理：浏览 / 单行改删 / 批量清空）──────────────────────────
// 契约：GET /api/roster-students（kind/class_id/keyword + 学号 keyset 游标）、
//       PUT/DELETE /api/roster-students/{studentId}、POST /api/roster-clear（dry_run 预演）。

export type RosterStudent = components["schemas"]["RosterStudent"]
export type RosterStudentCreateRequest = components["schemas"]["RosterStudentCreateRequest"]
export type RosterStudentsPage = components["schemas"]["RosterStudentsPage"]
export type RosterStudentUpdateRequest = components["schemas"]["RosterStudentUpdateRequest"]
export type RosterClearMode = components["schemas"]["RosterClearMode"]
export type RosterClearRequest = components["schemas"]["RosterClearRequest"]
export type RosterClearResult = components["schemas"]["RosterClearResult"]
export type RosterStudentsQuery = NonNullable<
  operations["getRosterStudents"]["parameters"]["query"]
>
export type ClassesQuery = NonNullable<operations["getClasses"]["parameters"]["query"]>
/** 班级下拉选项（ACTIVE 班级；名单筛选与编辑弹窗共用） */
export type RosterClassOption = components["schemas"]["Class"]

/** 名单学生列表（kind / class_id / keyword 过滤 + 学号 keyset 游标；ADMIN-only） */
export const listRosterStudents = async (
  query: RosterStudentsQuery,
): Promise<ApiResult<RosterStudentsPage>> => {
  const { data, response } = await client.GET("/api/roster-students", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 整行替换一个名单学生（学号不可改；两列班级不能同时为 null，后端 422） */
export const updateRosterStudent = async (
  studentId: string,
  body: RosterStudentUpdateRequest,
): Promise<ApiResult<RosterStudent>> => {
  const { data, response } = await client.PUT("/api/roster-students/{studentId}", {
    params: { path: { studentId }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 物理删除一个名单学生（账号保留、只清班级归属）；不存在/重复删除 404 */
export const deleteRosterStudent = async (studentId: string): Promise<ApiResult<true>> => {
  const { response, error } = await client.DELETE("/api/roster-students/{studentId}", {
    params: { path: { studentId }, ...csrf() },
  })
  const problem = problemOf(response, error)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(error, response.status))
  return ok(true)
}

/** 批量清空 / 删除名单行；dry_run=true 只统计不写库（响应结构一致） */
export const clearRoster = async (
  body: RosterClearRequest,
): Promise<ApiResult<RosterClearResult>> => {
  const { data, response } = await client.POST("/api/roster-clear", { params: csrf(), body })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 班级下拉全量选项：只取 ACTIVE 班，沿 next 翻页（100/页、5 页）；未取完时报错，不静默漏班。 */
export const listRosterClasses = async (): Promise<ApiResult<RosterClassOption[]>> => {
  const classes: RosterClassOption[] = []
  let cursor: string | undefined
  let complete = false
  for (let page = 0; page < 5; page++) {
    const query: ClassesQuery = { limit: 100, status: "ACTIVE", ...(cursor ? { cursor } : {}) }
    const { data, response } = await client.GET("/api/classes", { params: { query } })
    const problem = problemOf(response, data)
    if (problem || !data) return fail(problem ?? toProblem(data, response.status))
    classes.push(...(data.items ?? []))
    const next = nextCursorOf(data)
    if (!next) {
      complete = true
      break
    }
    cursor = next
  }
  if (!complete) {
    return fail(toProblem({ detail: "班级数量超过可一次加载的范围，请稍后重试。" }, 502))
  }
  return ok(classes)
}
