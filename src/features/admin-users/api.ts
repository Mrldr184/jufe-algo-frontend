/**
 * 后台用户管理的传输层（W2-18 / W2-19 契约）。
 *
 * 只做「调用生成客户端 + 归一成 {data, problem}」；不在这里写展示文案。
 * 契约要点：
 * - GET /api/users 支持 role/status/class_id/keyword + 游标分页；
 * - PATCH /api/users/{id} 改 role/status（**student_id 出现非 null 即 422**，本层不传）；
 * - DELETE /api/users/{id} 删除用户（ADMIN，不可逆：软删 + 8 域数据清除；重复删除仍 204）；
 * - POST /api/users/{id}/password-resets 返回**一次性**临时密码。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

export type AdminUser = components["schemas"]["User"]
export type AdminUsersPage = components["schemas"]["UsersPage"]
export type UserStatus = components["schemas"]["UserStatus"]
export type UserRole = components["schemas"]["UserRole"]
export type UserPatchRequest = components["schemas"]["UserPatchRequest"]
export type UsersQuery = NonNullable<operations["getUsers"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 用户列表（筛选 + 游标分页；cursor 从上一页 next 链接原样取用） */
export const listUsers = async (query: UsersQuery): Promise<ApiResult<AdminUsersPage>> => {
  const { data, response } = await client.GET("/api/users", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 改角色/状态（只传 role/status；student_id 一律不出现） */
export const patchUser = async (
  id: string,
  patch: Pick<UserPatchRequest, "role" | "status">,
): Promise<ApiResult<AdminUser>> => {
  const body: UserPatchRequest = {}
  if (patch.role) body.role = patch.role
  if (patch.status) body.status = patch.status
  const { data, response } = await client.PATCH("/api/users/{id}", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 删除用户（ADMIN；契约 private.yaml deleteUser）。
 *
 * 不可逆：软删 users（deleted_at、session_version+1）并在同一事务清除 8 个业务域的数据，
 * 不提供恢复入口（《用户与登录》）；对同一账号重复删除仍 204（幂等）。
 * 204 无响应体，所以成功态只看 status；403（不能删自己 / 其他 ADMIN）与 404（账号不存在）
 * 由调用方用 problemMessage 呈现，不在本层写文案。
 */
export const deleteUser = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/users/{id}", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/**
 * 重置密码：返回一次性临时密码（只在此响应出现一次）。
 * 调用方必须把它放「只读弹窗」展示，不在 store/日志/URL 里留存。
 */
export const resetUserPassword = async (id: string): Promise<ApiResult<string>> => {
  const { data, response } = await client.POST("/api/users/{id}/password-resets", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data.temporary_password)
}
