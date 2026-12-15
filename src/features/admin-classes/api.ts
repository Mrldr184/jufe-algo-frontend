/**
 * 后台班级管理的传输层（W2-18 / 《班级与名单》）。
 *
 * - 删除=归档（status=ARCHIVED）；有成员时 409，需先转班/合并；
 * - 合并：源班成员迁到同类型 + ACTIVE 的目标班，源班归档，重复合并 409；
 * - 成员列表用 GET /api/classes/{id}/members（**student_id/email 为 null，界面不展示**）。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

export type AdminClass = components["schemas"]["Class"]
export type AdminClassesPage = components["schemas"]["ClassesPage"]
export type ClassCreateRequest = components["schemas"]["ClassCreateRequest"]
export type ClassPatchRequest = components["schemas"]["ClassPatchRequest"]
export type ClassMergeRequest = components["schemas"]["ClassMergeRequest"]
export type ClassMergeResponse = components["schemas"]["ClassMergeResponse"]
export type ClassType = components["schemas"]["ClassType"]
export type ClassStatus = components["schemas"]["ClassStatus"]
export type ClassesQuery = NonNullable<operations["getClasses"]["parameters"]["query"]>
export type ClassMembersPage = components["schemas"]["UsersPage"]

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

export const listClasses = async (query: ClassesQuery): Promise<ApiResult<AdminClassesPage>> => {
  const { data, response } = await client.GET("/api/classes", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

export const createClass = async (body: ClassCreateRequest): Promise<ApiResult<AdminClass>> => {
  const { data, response } = await client.POST("/api/classes", {
    params: { header: { "X-CSRF-Token": currentCsrfToken() } },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

export const patchClass = async (
  id: string,
  body: ClassPatchRequest,
): Promise<ApiResult<AdminClass>> => {
  const { data, response } = await client.PATCH("/api/classes/{id}", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 删除=归档；有成员时后端 409（前端展示 problem.detail，不自行推断） */
export const archiveClass = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/classes/{id}", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

export const listClassMembers = async (
  id: string,
  query: NonNullable<operations["getClassMembers"]["parameters"]["query"]>,
): Promise<ApiResult<ClassMembersPage>> => {
  const { data, response } = await client.GET("/api/classes/{id}/members", {
    params: { path: { id }, query },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

export const mergeClasses = async (
  body: ClassMergeRequest,
): Promise<ApiResult<ClassMergeResponse>> => {
  const { data, response } = await client.POST("/api/class-merges", {
    params: { header: { "X-CSRF-Token": currentCsrfToken() } },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}
