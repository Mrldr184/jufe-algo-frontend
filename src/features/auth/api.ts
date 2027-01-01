/**
 * features/auth 的传输层适配。
 *
 * 职责边界（ADR-013）：只有本文件接触生成类型与 HTTP；页面拿到的是「结果 + problem」领域结果。
 * 契约：public.yaml 的 /api/auth/{claim-registrations,teacher-registrations,password,session}。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components } from "@/api/gen/types"
import type { SessionApi, SessionPayload } from "@/shared/stores/auth"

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

/*
 * 会话三件套是 shared/stores/auth 声明的 SessionApi 端口的实现：
 * 只做传输，problem 原样交给 store 解读语义
 * （401 是「未登录」还是「凭证错误」、失败要不要提示，由 store 按场景决定）。
 * 生成的 Session 在这里落成领域类型 SessionPayload，契约漂移会在下面的 sessionApi 赋值处报编译错误。
 */

/**
 * 登录：POST /api/auth/session → 200 会话；失败统一 401 UNAUTHENTICATED problem。
 * 用户名/密码明文走 TLS，无客户端预哈希（ADR-017）；remember 只透传，Cookie 持久与否由后端决定（ADR-030）。
 */
export const createSession = async (
  username: string,
  password: string,
  remember: boolean,
): Promise<ApiResult<SessionPayload>> => {
  const { data, response } = await client.POST("/api/auth/session", {
    body: { username, password, remember },
  })
  return { data: data ?? null, problem: problemOf(response, data) }
}

/** 探测当前会话：GET /api/auth/session；未登录/会话失效时后端返回 401 problem。 */
export const getSession = async (): Promise<ApiResult<SessionPayload>> => {
  const { data, response } = await client.GET("/api/auth/session")
  return { data: data ?? null, problem: problemOf(response, data) }
}

/** 登出：DELETE /api/auth/session → 204（无响应体）；有会话但 CSRF 不匹配时 403。 */
export const deleteSession = async (): Promise<ApiResult<null>> => {
  const { response } = await client.DELETE("/api/auth/session")
  return { data: null, problem: problemOf(response) }
}

/** 装进 auth store 的会话实现；由组合根（src/main.ts）经 installAuthApi 注入，不经 features/auth 桶导出 */
export const sessionApi: SessionApi = { createSession, getSession, deleteSession }
