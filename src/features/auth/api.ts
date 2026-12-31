/**
 * features/auth 的传输层适配。
 *
 * 职责边界（ADR-013）：只有本文件接触生成类型与 HTTP；页面拿到的是「结果 + problem」领域结果。
 * 契约：public.yaml 的 /api/auth/{claim-registrations,teacher-registrations,password,session}。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components } from "@/api/gen/types"

export type UserSummary = components["schemas"]["UserSummary"]
export type ClaimRegistrationRequest = components["schemas"]["ClaimRegistrationRequest"]
export type TeacherRegistrationRequest = components["schemas"]["TeacherRegistrationRequest"]
export type PasswordChangeRequest = components["schemas"]["PasswordChangeRequest"]

/** 统一的「成功数据 / problem」结果；页面据此渲染五态，不抛异常 */
export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 学生认领注册：POST /api/auth/claim-registrations（201 + 用户摘要，不带 Location） */
export const claimRegister = async (
  input: ClaimRegistrationRequest,
): Promise<ApiResult<UserSummary>> => {
  const { data, response } = await client.POST("/api/auth/claim-registrations", { body: input })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 教师邀请码注册：POST /api/auth/teacher-registrations（201 + 用户摘要） */
export const teacherRegister = async (
  input: TeacherRegistrationRequest,
): Promise<ApiResult<UserSummary>> => {
  const { data, response } = await client.POST("/api/auth/teacher-registrations", { body: input })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 修改自己的密码：PATCH /api/auth/password → 204。
 * 成功后其它设备旧会话立即失效（session_version+1），本次会话保留。
 */
export const changePassword = async (input: PasswordChangeRequest): Promise<ApiResult<true>> => {
  const { data, response } = await client.PATCH("/api/auth/password", {
    body: input,
    params: { header: { "X-CSRF-Token": currentCsrfToken() } },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(null, response.status))
  return ok(true)
}
