/**
 * feature 传输层的统一调用包装（openapi-fetch 结果 → { data, problem }）。
 *
 * - 成功：{ data, problem: null }；失败：{ data: null, problem }，problem 原样透传不吞字段。
 * - 非 2xx 优先取中间件挂在 response 上的 problem；缺失时按响应体与状态码兜底。
 * - 成功但响应体为空按旧语义算失败；只认状态码的接口用 callNoContent，
 *   会话接口用 callRaw（成功空体仍是 { data: null, problem: null }，由 store 解读）。
 */
import { problemOf } from "./client"
import { toProblem, type Problem } from "./problem"

/** 统一的「成功数据 / problem」结果；页面据此渲染五态，不抛异常 */
export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

export const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
export const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** openapi-fetch 的返回形状（成功与失败分支二选一） */
export interface FetchResult<T, E = unknown> {
  data?: T
  error?: E
  response: Response
}

const bodyOf = <T, E>({ data, error }: FetchResult<T, E>): unknown => data ?? error

/** 有响应体的调用：problem 优先；无 problem 但 data 为空也归一成 problem */
export const call = <T, E = unknown>(result: FetchResult<T, E>): ApiResult<T> => {
  const { data, response } = result
  const body = bodyOf(result)
  const problem = problemOf(response, body)
  if (problem || !data) return fail(problem ?? toProblem(body, response.status))
  return ok(data)
}

/** 只认状态码的调用（204 等）：problem 优先，状态码不符按兜底 problem 返回 */
export const callNoContent = (
  result: FetchResult<unknown, unknown>,
  expectedStatus = 204,
): ApiResult<true> => {
  const { response } = result
  const body = bodyOf(result)
  const problem = problemOf(response, body)
  if (problem) return fail(problem)
  if (response.status !== expectedStatus) return fail(toProblem(body, response.status))
  return ok(true)
}

/** 会话接口：成功但无 body 时保持 { data: null, problem: null }，problem 原样透传 */
export const callRaw = <T, E = unknown>(result: FetchResult<T, E>): ApiResult<T> => {
  const { data, response } = result
  return { data: data ?? null, problem: problemOf(response, data ?? result.error) }
}
