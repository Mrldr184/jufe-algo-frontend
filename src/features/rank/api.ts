/**
 * 排行榜传输层（《统计怎么算》）。
 *
 * 契约：GET /api/rankings?scope=GLOBAL|CLASS|TEAM&scope_id&period=CAREER|WEEK&limit&cursor
 * - **keyset 游标分页**（不是 offset）；非法游标 → 400 INVALID_ARGUMENT，要给人话 + 重试；
 * - scope=CLASS/TEAM 必须给 scope_id，GLOBAL 不许给（否则 400）。
 *
 * 「我的班级 / 我的团队」没有专用接口，只能从本人数据里取：
 * - 班级：GET /api/users/{id} 的行政班（缺省回选修班）；
 * - 团队：GET /api/teams 的 my_role 过滤（一人一队；契约无 mine 参数）。
 */
import { client, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import { nextCursorOf } from "@/shared/utils/cursor"
import type { components, operations } from "@/api/gen/types"

export type RankingsPage = components["schemas"]["RankingsPage"]
export type RankingRow = components["schemas"]["RankingRow"]
/**
 * 排行榜响应还带当前登录者在这份快照里的 my_rank（可为 null）。
 * 生成类型重新生成前先用窄类型接住；字段缺失（旧后端）按 null 处理。
 */
export type RankingsPageWithMyRank = RankingsPage & { my_rank?: RankingRow | null }
export type RankingScope = components["schemas"]["RankingScope"]
export type RankingPeriod = components["schemas"]["RankingPeriod"]
export type RankingsQuery = NonNullable<operations["getRankings"]["parameters"]["query"]>
export type TeamsQuery = NonNullable<operations["getTeams"]["parameters"]["query"]>

/** 可作为 scope_id 的本人归属（班级 / 团队） */
export interface RankingScopeTarget {
  id: string
  name: string
}

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

export const fetchRankings = async (
  query: RankingsQuery,
): Promise<ApiResult<RankingsPageWithMyRank>> => {
  const { data, response } = await client.GET("/api/rankings", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data as RankingsPageWithMyRank)
}

/** 本人班级（「我的班级」榜的 scope_id）：行政班优先，其次选修班；都没有返回 null */
export const fetchMyClassScope = async (
  userId: string,
): Promise<ApiResult<RankingScopeTarget | null>> => {
  const { data, response } = await client.GET("/api/users/{id}", {
    params: { path: { id: userId } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  const admin = data.admin_class
  const elective = data.elective_class
  const id = admin?.id ?? elective?.id ?? null
  if (!id) return ok(null)
  const name = admin ? admin.name : (elective?.name ?? "")
  return ok({ id, name })
}

/**
 * 我所在的团队（「我的团队」榜的 scope_id）。
 * 契约没有 mine 过滤参数，按 created_at 倒序翻页找 my_role，找到即停（最多 5 页）。
 */
export const findMyTeamScope = async (): Promise<ApiResult<RankingScopeTarget | null>> => {
  let cursor: string | undefined
  for (let page = 0; page < 5; page++) {
    const query: TeamsQuery = { limit: 100, ...(cursor ? { cursor } : {}) }
    const { data, response } = await client.GET("/api/teams", { params: { query } })
    const problem = problemOf(response, data)
    if (problem || !data) return fail(problem ?? toProblem(data, response.status))
    const mine = (data.items ?? []).find(
      (team) => team.my_role !== null && team.status === "ACTIVE",
    )
    if (mine) return ok({ id: mine.id, name: mine.name })
    const next = nextCursorOf(data)
    if (!next) break
    cursor = next
  }
  return ok(null)
}
