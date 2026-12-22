/**
 * features/task 的传输层：任务（TASK）域全部接口。
 *
 * 契约（private.yaml + components/task.yaml + 生成类型）：
 * - GET/POST /api/tasks、GET/PATCH /api/tasks/{id}、POST /api/tasks/{id}/archive
 * - GET /api/tasks/{id}/statistics、GET /api/tasks/{id}/progress
 * - POST /api/tasks/{id}/checks（MANUAL 人工确认/撤销）
 * - GET /api/task-targets/{type}/{id}/summary、GET /api/task-badge-counts
 * - POST /api/problems/resolve（题目粘贴解析，纯函数无写库）
 *
 * 本文件只做「调用生成客户端 + 归一成 {data, problem}」，不写展示文案。
 * 字段名一律 snake_case（生成类型），页面使用本文件导出的领域别名。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"
import { nextCursorOf } from "@/shared/utils/cursor"

export type Task = components["schemas"]["Task"]
export type TasksPage = components["schemas"]["TasksPage"]
export type TasksQuery = NonNullable<operations["getTasks"]["parameters"]["query"]>
export type TaskStatus = components["schemas"]["TaskStatus"]
export type TaskStatusFilter = components["schemas"]["TaskStatusFilter"]
export type TaskTarget = components["schemas"]["TaskTarget"]
export type TaskTargetInput = components["schemas"]["TaskTargetInput"]
export type TaskTargetType = components["schemas"]["TaskTargetType"]
export type TaskItem = components["schemas"]["TaskItem"]
export type TaskItemInput = components["schemas"]["TaskItemInput"]
export type TaskItemType = components["schemas"]["TaskItemType"]
export type TaskCreateRequest = components["schemas"]["TaskCreateRequest"]
export type TaskUpdateResponse = components["schemas"]["TaskUpdateResponse"]
export type TaskStatistics = components["schemas"]["TaskStatistics"]
export type TaskItemStatistics = components["schemas"]["TaskItemStatistics"]
export type TaskProgress = components["schemas"]["TaskProgress"]
export type TaskProgressMember = components["schemas"]["TaskProgressMember"]
export type TaskProgressItem = components["schemas"]["TaskProgressItem"]
export type TaskCheckRequest = components["schemas"]["TaskCheckRequest"]
export type TaskCheckResult = components["schemas"]["TaskCheckResult"]
export type TaskTargetSummary = components["schemas"]["TaskTargetSummary"]
export type TaskBadgeCounts = components["schemas"]["TaskBadgeCounts"]
export type ProblemResolveRequest = components["schemas"]["ProblemResolveRequest"]
export type ProblemResolveItem = components["schemas"]["ProblemResolveItem"]
export type ProblemResolveResponse = components["schemas"]["ProblemResolveResponse"]
export type TaskClass = components["schemas"]["Class"]
export type ClassType = components["schemas"]["ClassType"]
export type TaskUser = components["schemas"]["UserDetail"]
export type TaskTeam = components["schemas"]["Team"]
export type TeamsQuery = NonNullable<operations["getTeams"]["parameters"]["query"]>
export type ClassesQuery = NonNullable<operations["getClasses"]["parameters"]["query"]>
export type TaskTargetSummaryQuery = NonNullable<
  operations["getTaskTargetSummary"]["parameters"]["query"]
>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

const csrf = (): { header: { "X-CSRF-Token": string } } => ({
  header: { "X-CSRF-Token": currentCsrfToken() },
})

/** 任务列表（游标分页；响应含 data_synced_at 全局水位） */
export const listTasks = async (query: TasksQuery): Promise<ApiResult<TasksPage>> => {
  const { data, response } = await client.GET("/api/tasks", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 任务详情；非成员学生 403、不存在 404 */
export const getTask = async (id: string): Promise<ApiResult<Task>> => {
  const { data, response } = await client.GET("/api/tasks/{id}", { params: { path: { id } } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 创建任务：201 + Location */
export const createTask = async (body: TaskCreateRequest): Promise<ApiResult<Task>> => {
  const { data, response } = await client.POST("/api/tasks", { params: csrf(), body })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 修改任务：旧任务归档 + 新建，201 返回 {task, archived_task_id} */
export const updateTask = async (
  id: string,
  body: TaskCreateRequest,
): Promise<ApiResult<TaskUpdateResponse>> => {
  const { data, response } = await client.PATCH("/api/tasks/{id}", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 归档：ACTIVE → ARCHIVED，写快照；重复归档 409 */
export const archiveTask = async (id: string): Promise<ApiResult<Task>> => {
  const { data, response } = await client.POST("/api/tasks/{id}/archive", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 删除任务：物理删除，级联删掉题项 / 对象 / 人工确认 / 归档快照，不可恢复。
 * confirm_title 必须与服务端标题一致（否则 422）；重复删除/不存在 404。
 */
export const deleteTask = async (id: string, confirmTitle: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/tasks/{id}", {
    params: { path: { id }, query: { confirm_title: confirmTitle }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/** 统计：ACTIVE 实时判定；ARCHIVED 只读归档快照（from_snapshot=true） */
export const getTaskStatistics = async (id: string): Promise<ApiResult<TaskStatistics>> => {
  const { data, response } = await client.GET("/api/tasks/{id}/statistics", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 成员进度：成员也可读自己参与的任务；ARCHIVED 只读快照 */
export const getTaskProgress = async (id: string): Promise<ApiResult<TaskProgress>> => {
  const { data, response } = await client.GET("/api/tasks/{id}/progress", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 人工确认/撤销（仅 MANUAL；ARCHIVED 409） */
export const checkTaskItem = async (
  id: string,
  body: TaskCheckRequest,
): Promise<ApiResult<TaskCheckResult>> => {
  const { data, response } = await client.POST("/api/tasks/{id}/checks", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 对象任务汇总（只回计数） */
export const getTaskTargetSummary = async (
  type: TaskTargetType,
  id: string,
  query: TaskTargetSummaryQuery,
): Promise<ApiResult<components["schemas"]["TaskTargetSummaryPage"]>> => {
  const { data, response } = await client.GET("/api/task-targets/{type}/{id}/summary", {
    params: { path: { type, id }, query },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 侧栏红点：别人布置给我且未完成的 ACTIVE 任务数 */
export const getTaskBadgeCounts = async (): Promise<ApiResult<TaskBadgeCounts>> => {
  const { data, response } = await client.GET("/api/task-badge-counts")
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 题目解析（批量 ≤20 行/次；本函数只发请求，不截断 —— 上限由 paste 工具校验）。
 * 返回 items 与输入顺序一致；recognized=false 时其余字段为 null。
 */
export const resolveProblems = async (
  urls: string[],
  text?: string,
): Promise<ApiResult<ProblemResolveResponse>> => {
  const { data, response } = await client.POST("/api/problems/resolve", {
    params: csrf(),
    body: { urls, ...(text ? { text } : {}) },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 用户详情（任务表单解析「我班」目标 ID 用；学生读自己也允许） */
export const getUserDetail = async (id: string): Promise<ApiResult<TaskUser>> => {
  const { data, response } = await client.GET("/api/users/{id}", { params: { path: { id } } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** staff 可读的班级全量候选：沿 next 翻页（上限 100/页、5 页）；未取完时报错，不静默漏班。 */
export const listTaskClasses = async (): Promise<ApiResult<TaskClass[]>> => {
  const classes: TaskClass[] = []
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

/**
 * 我所在的团队（一人一队；列表过滤 my_role !== null）。
 * 契约没有 mine 过滤参数，按 created_at 倒序翻页；找到即停，最多 5 页。
 */
export const findMyTeams = async (): Promise<ApiResult<TaskTeam[]>> => {
  const teams: TaskTeam[] = []
  let cursor: string | undefined
  for (let page = 0; page < 5; page++) {
    const query: TeamsQuery = { limit: 100, ...(cursor ? { cursor } : {}) }
    const { data, response } = await client.GET("/api/teams", { params: { query } })
    const problem = problemOf(response, data)
    if (problem || !data) return fail(problem ?? toProblem(data, response.status))
    const mine = (data.items ?? []).filter((team) => team.my_role !== null)
    teams.push(...mine)
    if (teams.length > 0) break
    const next = nextCursorOf(data)
    if (!next) break
    cursor = next
  }
  return ok(teams)
}
