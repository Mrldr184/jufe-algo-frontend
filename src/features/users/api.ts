/**
 * features/users 的传输层适配（资料页）。
 *
 * 契约：private.yaml 的 GET/PATCH /api/users/{id}。
 * - GET 返回 UserDetail：无邮箱；班级为 ClassRef | null；
 * - PATCH 本人只能改 username；姓名只读（改名走 ADMIN 名单重导），
 *   email/name 等未声明字段由服务端严格解码拒绝；student_id 拒改。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components } from "@/api/gen/types"

export type UserDetail = components["schemas"]["UserDetail"]
export type UserOJAccount = components["schemas"]["UserOJAccount"]
export type ClassRef = components["schemas"]["ClassRef"]
export type UserPatchRequest = components["schemas"]["UserPatchRequest"]
export type UserTeam = components["schemas"]["UserTeam"]
export type UserTeamResponse = components["schemas"]["UserTeamResponse"]

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 读取用户详情（本人或任意登录用户；student_id 仅本人/staff 有值） */
export const fetchUser = async (id: string): Promise<ApiResult<UserDetail>> => {
  const { data, response } = await client.GET("/api/users/{id}", { params: { path: { id } } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 用户当前所属团队（任何登录用户可读；无队返回 team:null，用户不存在 404） */
export const getUserTeam = async (id: string): Promise<ApiResult<UserTeamResponse>> => {
  const { data, response } = await client.GET("/api/users/{id}/team", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 本人修改用户名；**不要**传 name/email/student_id（服务端严格解码/拒改） */
export const updateUsername = async (
  id: string,
  username: string,
): Promise<ApiResult<UserDetail>> => {
  const body: Pick<UserPatchRequest, "username"> = { username }
  const { data, response } = await client.PATCH("/api/users/{id}", {
    params: { path: { id }, header: { "X-CSRF-Token": currentCsrfToken() } },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}
