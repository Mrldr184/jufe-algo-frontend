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
import { client, csrfHeaders } from "@/shared/api/client"
import { call, callNoContent, type ApiResult } from "@/shared/api/call"
import type { components, operations } from "@/api/gen/types"

/* ---------------- 公告（bulletins） ---------------- */

export type BulletinListItem = components["schemas"]["BulletinListItem"]
export type BulletinsPage = components["schemas"]["BulletinsPage"]
export type Bulletin = components["schemas"]["Bulletin"]
export type BulletinCreateRequest = components["schemas"]["BulletinCreateRequest"]
export type BulletinPatchRequest = components["schemas"]["BulletinPatchRequest"]
export type BulletinsQuery = NonNullable<operations["getBulletins"]["parameters"]["query"]>

export type { ApiResult }

/* =============================== 公告 =============================== */

/** 公告列表：is_pinned DESC, created_at DESC；列表项不含 content_md */
export const listBulletins = async (query: BulletinsQuery): Promise<ApiResult<BulletinsPage>> =>
  call(await client.GET("/api/bulletins", { params: { query } }))

/** 发布公告（staff）：201 + Location + Bulletin */
export const createBulletin = async (body: BulletinCreateRequest): Promise<ApiResult<Bulletin>> =>
  call(await client.POST("/api/bulletins", { params: csrfHeaders(), body }))

/** 公告详情（含 Markdown 正文）；不存在 404 */
export const getBulletin = async (id: string): Promise<ApiResult<Bulletin>> =>
  call(await client.GET("/api/bulletins/{id}", { params: { path: { id } } }))

/** 更新公告（staff）：字段可选，出现即更新；空对象 400、content_md 空串 400 */
export const updateBulletin = async (
  id: string,
  body: BulletinPatchRequest,
): Promise<ApiResult<Bulletin>> =>
  call(
    await client.PATCH("/api/bulletins/{id}", {
      params: { path: { id }, ...csrfHeaders() },
      body,
    }),
  )

/** 删除公告（staff）：204；物理删除不可恢复，重复删除 404 */
export const deleteBulletin = async (id: string): Promise<ApiResult<true>> =>
  callNoContent(
    await client.DELETE("/api/bulletins/{id}", { params: { path: { id }, ...csrfHeaders() } }),
  )
