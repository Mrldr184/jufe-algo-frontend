/**
 * 文化域传输层（CUL / W5）：文章、图片资产、荣誉墙。
 *
 * 契约（private.yaml culture 段，17 个 operation）：
 * - 文章：GET/POST /api/culture/articles、GET/PATCH/DELETE /api/culture/articles/{id}
 * - 互动：PUT/DELETE /api/culture/articles/{id}/likes、.../favorites（均幂等）
 * - 图片：GET/POST /api/culture/assets、GET /api/culture/assets/{id}（二进制）
 * - 荣誉：GET/POST /api/culture/honors、GET/PATCH/DELETE /api/culture/honors/{id}
 *
 * 本文件只做「调用生成客户端 + 归一成 {data, problem}」，不写展示文案。
 * 文章/荣誉 ID 都是 UUIDv7 字符串（不是 v1 的数字 ID），页面不得自行拼 URL 查询。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

export type CultureArticleCategory = components["schemas"]["CultureArticleCategory"]
export type CultureArticleStatus = components["schemas"]["CultureArticleStatus"]
export type CultureArticleListStatus = components["schemas"]["CultureArticleListStatus"]
export type CultureReviewStatus = components["schemas"]["CultureReviewStatus"]
export type CultureArticle = components["schemas"]["CultureArticleListItem"]
export type CultureArticleDetail = components["schemas"]["CultureArticleDetail"]
export type CultureArticlesPage = components["schemas"]["CultureArticlesPage"]
export type CultureArticleCreateRequest = components["schemas"]["CultureArticleCreateRequest"]
export type CultureArticlePatchRequest = components["schemas"]["CultureArticlePatchRequest"]
export type CultureAsset = components["schemas"]["CultureAsset"]
export type CultureAssetsPage = components["schemas"]["CultureAssetsPage"]
export type CultureLikeState = components["schemas"]["CultureLikeState"]
export type CultureFavoriteState = components["schemas"]["CultureFavoriteState"]
export type CultureHonor = components["schemas"]["CultureHonor"]
export type CultureHonorMember = components["schemas"]["CultureHonorMember"]
export type CultureHonorsPage = components["schemas"]["CultureHonorsPage"]
export type CultureHonorCreateRequest = components["schemas"]["CultureHonorCreateRequest"]
export type CultureHonorPatchRequest = components["schemas"]["CultureHonorPatchRequest"]
/** 荣誉成员搜索用的用户投影（GET /api/users?keyword=，仅 staff 可用） */
export type CultureUser = components["schemas"]["User"]

export type CultureArticlesQuery = NonNullable<
  operations["getCultureArticles"]["parameters"]["query"]
>
export type CultureHonorsQuery = NonNullable<operations["getCultureHonors"]["parameters"]["query"]>
export type CultureAssetsQuery = NonNullable<operations["getCultureAssets"]["parameters"]["query"]>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 生成契约把 X-CSRF-Token 声明为必填 header；真实值由 shared/api/client 的中间件覆盖 */
const csrf = (): { header: { "X-CSRF-Token": string } } => ({
  header: { "X-CSRF-Token": currentCsrfToken() },
})

/**
 * 文章列表（游标分页；学生只可见 PUBLISHED；category=HONOR 一律 400）。
 *
 * favorited=me 是服务端收藏过滤（W7-R35）：只返回当前用户收藏的已发布文章，
 * 其他取值 400；排序仍按 pinned/published_at（不按收藏时间），游标语义不变。
 */
export const fetchCultureArticles = async (
  query: CultureArticlesQuery,
): Promise<ApiResult<CultureArticlesPage>> => {
  const { data, response } = await client.GET("/api/culture/articles", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 文章详情（含正文与当前用户 liked/favorited；不可见文章按 404 处理） */
export const fetchCultureArticle = async (id: string): Promise<ApiResult<CultureArticleDetail>> => {
  const { data, response } = await client.GET("/api/culture/articles/{id}", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 投稿：学生落 PENDING；拥 culture.publish_direct 的 staff 直接 PUBLISHED */
export const createCultureArticle = async (
  body: CultureArticleCreateRequest,
): Promise<ApiResult<CultureArticleDetail>> => {
  const { data, response } = await client.POST("/api/culture/articles", {
    params: csrf(),
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 更新：内容字段（作者改后回 PENDING）/ status+reject_reason（staff 审核）/ pinned（置顶） */
export const updateCultureArticle = async (
  id: string,
  body: CultureArticlePatchRequest,
): Promise<ApiResult<CultureArticleDetail>> => {
  const { data, response } = await client.PATCH("/api/culture/articles/{id}", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 删除文章（硬删除，204 无响应体；**不可恢复**，没有回收站）。
 *
 * - `confirm_title` 必填：必须与文章标题（去首尾空白）完全一致，否则 422 UNPROCESSABLE
 *   （防误触，与 DELETE /api/tasks/{id} 的 confirm_title 同口径）；
 * - 权限：作者本人或 staff（助教/教师/管理员），其他人 403（鉴权先于标题比对）；
 * - 任何状态都可删（DRAFT/PENDING/REJECTED/PUBLISHED/ARCHIVED）；
 * - 重复删除同一 id 返回 404（硬删除无残留行，不做 204 幂等）。
 */
export const deleteCultureArticle = async (
  id: string,
  confirmTitle: string,
): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/culture/articles/{id}", {
    params: { path: { id }, query: { confirm_title: confirmTitle }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/** 点赞 / 取消点赞（幂等；仅 PUBLISHED 可互动） */
export const setCultureArticleLike = async (
  id: string,
  liked: boolean,
): Promise<ApiResult<CultureLikeState>> => {
  const path = { path: { id }, ...csrf() }
  const { data, response } = liked
    ? await client.PUT("/api/culture/articles/{id}/likes", { params: path })
    : await client.DELETE("/api/culture/articles/{id}/likes", { params: path })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 收藏 / 取消收藏（幂等；仅 PUBLISHED 可互动） */
export const setCultureArticleFavorite = async (
  id: string,
  favorited: boolean,
): Promise<ApiResult<CultureFavoriteState>> => {
  const path = { path: { id }, ...csrf() }
  const { data, response } = favorited
    ? await client.PUT("/api/culture/articles/{id}/favorites", { params: path })
    : await client.DELETE("/api/culture/articles/{id}/favorites", { params: path })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 上传文化图片（multipart，字段名 file）。
 *
 * 不做任何压缩/改写：File 自带 image/jpeg|png|webp 的 type，浏览器会把它作为
 * multipart part 的 Content-Type（不能手动设请求头 Content-Type，否则丢 boundary）。
 * 服务端仍会按字节嗅探；413/415/422 由页面映射成人话。
 */
export const uploadCultureAsset = async (file: File): Promise<ApiResult<CultureAsset>> => {
  const form = new FormData()
  form.append("file", file, file.name || "image")
  const { data, response } = await client.POST("/api/culture/assets", {
    body: form as unknown as components["schemas"]["CultureAssetUploadRequest"],
    bodySerializer: () => form,
    params: csrf(),
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 我上传的图片资产（封面选择器可选；当前默认按 id 预览） */
export const fetchCultureAssets = async (
  query: CultureAssetsQuery,
): Promise<ApiResult<CultureAssetsPage>> => {
  const { data, response } = await client.GET("/api/culture/assets", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 荣誉墙列表（游标分页；成员删号时 members[].name 为 null） */
export const fetchCultureHonors = async (
  query: CultureHonorsQuery,
): Promise<ApiResult<CultureHonorsPage>> => {
  const { data, response } = await client.GET("/api/culture/honors", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 荣誉条目详情（所有登录用户可读） */
export const fetchCultureHonor = async (id: string): Promise<ApiResult<CultureHonor>> => {
  const { data, response } = await client.GET("/api/culture/honors/{id}", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 新增荣誉（仅 culture.honor_write：管理员/教师；引用目标不存在 422） */
export const createCultureHonor = async (
  body: CultureHonorCreateRequest,
): Promise<ApiResult<CultureHonor>> => {
  const { data, response } = await client.POST("/api/culture/honors", {
    params: csrf(),
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 更新荣誉（字段全可选；member_user_ids 出现即整体替换） */
export const updateCultureHonor = async (
  id: string,
  body: CultureHonorPatchRequest,
): Promise<ApiResult<CultureHonor>> => {
  const { data, response } = await client.PATCH("/api/culture/honors/{id}", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 删除荣誉（204；物理删除，不可恢复） */
export const deleteCultureHonor = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/culture/honors/{id}", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/**
 * 搜索荣誉成员（GET /api/users?keyword=，仅 staff 可用；学生 403）。
 *
 * 该调用属于 IAM 域，但荣誉表单在本域内闭环（features 之间禁止互相 import，
 * 见 ESLint 分层边界），因此放在文化域的传输层，页面不需要知道生成类型。
 */
export const searchCultureUsers = async (
  keyword: string,
  limit = 20,
): Promise<ApiResult<CultureUser[]>> => {
  const { data, response } = await client.GET("/api/users", {
    params: { query: { keyword: keyword.trim(), limit } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data.items ?? [])
}
