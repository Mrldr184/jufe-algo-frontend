/**
 * 内容域传输层（06 · 公告）。
 *
 * 契约来源：private.yaml 的 bulletins 段（14 个 operation，tags: [bulletins]）
 * 与生成类型 src/api/gen/types.ts。本层只做「调用生成客户端 + 归一成 {data, problem}」，
 * 不写展示文案；写接口统一带 X-CSRF-Token（CSRF 双提交，值来自会话）。
 *
 * 分页口径：一律 keyset 游标 —— next 链接原样回传（shared/utils/cursor），
 * 客户端不解析游标内容，也不猜 total。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

/* ---------------- 公告（bulletins） ---------------- */

export type BulletinListItem = components["schemas"]["BulletinListItem"]
export type BulletinsPage = components["schemas"]["BulletinsPage"]
export type Bulletin = components["schemas"]["Bulletin"]
export type BulletinCreateRequest = components["schemas"]["BulletinCreateRequest"]
export type BulletinPatchRequest = components["schemas"]["BulletinPatchRequest"]
export type BulletinsQuery = NonNullable<operations["getBulletins"]["parameters"]["query"]>

/** 传输层统一返回：成功给 data，失败给 problem（页面用 problemMessage 转中文） */
export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** CSRF 头（生成契约把 X-CSRF-Token 声明为必填；值来自会话，没有时传空串交给后端 403） */
const csrf = (): { header: { "X-CSRF-Token": string } } => ({
  header: { "X-CSRF-Token": currentCsrfToken() },
})

/* =============================== 公告 =============================== */

/** 公告列表：is_pinned DESC, created_at DESC；列表项不含 content_md */
export const listBulletins = async (query: BulletinsQuery): Promise<ApiResult<BulletinsPage>> => {
  const { data, response } = await client.GET("/api/bulletins", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 发布公告（staff）：201 + Location + Bulletin */
export const createBulletin = async (body: BulletinCreateRequest): Promise<ApiResult<Bulletin>> => {
  const { data, response } = await client.POST("/api/bulletins", { params: csrf(), body })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 公告详情（含 Markdown 正文）；不存在 404 */
export const getBulletin = async (id: string): Promise<ApiResult<Bulletin>> => {
  const { data, response } = await client.GET("/api/bulletins/{id}", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 更新公告（staff）：字段可选，出现即更新；空对象 400、content_md 空串 400 */
export const updateBulletin = async (
  id: string,
  body: BulletinPatchRequest,
): Promise<ApiResult<Bulletin>> => {
  const { data, response } = await client.PATCH("/api/bulletins/{id}", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 删除公告（staff）：204；物理删除不可恢复，重复删除 404 */
export const deleteBulletin = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/bulletins/{id}", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}
