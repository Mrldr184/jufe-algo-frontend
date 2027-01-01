/**
 * 后台班级管理的传输层（《班级与名单》）。
 *
 * - 删除=归档（status=ARCHIVED）；有成员时 409，需先转班/合并；
 * - 合并：源班成员迁到同类型 + ACTIVE 的目标班，源班归档，重复合并 409；
 * - 成员列表用 GET /api/classes/{id}/members（**student_id/email 为 null，界面不展示**）。
 */
import { client, csrfHeaders } from "@/shared/api/client"
import { call, callNoContent, type ApiResult } from "@/shared/api/call"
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

export type { ApiResult }

export const listClasses = async (query: ClassesQuery): Promise<ApiResult<AdminClassesPage>> =>
  call(await client.GET("/api/classes", { params: { query } }))

export const createClass = async (body: ClassCreateRequest): Promise<ApiResult<AdminClass>> =>
  call(await client.POST("/api/classes", { params: csrfHeaders(), body }))

export const patchClass = async (
  id: string,
  body: ClassPatchRequest,
): Promise<ApiResult<AdminClass>> =>
  call(
    await client.PATCH("/api/classes/{id}", { params: { path: { id }, ...csrfHeaders() }, body }),
  )

/** 删除=归档；有成员时后端 409（前端展示 problem.detail，不自行推断） */
export const archiveClass = async (id: string): Promise<ApiResult<true>> =>
  callNoContent(
    await client.DELETE("/api/classes/{id}", { params: { path: { id }, ...csrfHeaders() } }),
  )

export const listClassMembers = async (
  id: string,
  query: NonNullable<operations["getClassMembers"]["parameters"]["query"]>,
): Promise<ApiResult<ClassMembersPage>> =>
  call(await client.GET("/api/classes/{id}/members", { params: { path: { id }, query } }))

export const mergeClasses = async (
  body: ClassMergeRequest,
): Promise<ApiResult<ClassMergeResponse>> =>
  call(await client.POST("/api/class-merges", { params: csrfHeaders(), body }))
