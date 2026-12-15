/**
 * features/team 传输层（W4-11 / 《团队》）。
 *
 * 契约：api/openapi/components/team.yaml + private.yaml 的 teams /
 * team-applications / team-ownership-transfers / team-badge-counts 段。
 * - 字段 snake_case、时间 RFC3339（字符串，不再有 unix 秒口径）；
 * - 错误码：重复 PENDING 申请 409 ALREADY_EXISTS；已是成员/已在其他 ACTIVE 团队/
 *   满员/已解散 409 FAILED_PRECONDITION；教师 create/apply 403；
 * - 成员 / 申请投影不含学号与邮箱，页面也不展示。
 *
 * 本层只做「调用生成客户端 + 归一成 {data, problem}」，不写展示文案。
 */
import { client, currentCsrfToken, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import { nextCursorOf } from "@/shared/utils/cursor"
import type { components, operations } from "@/api/gen/types"

export type Team = components["schemas"]["Team"]
export type TeamStatus = components["schemas"]["TeamStatus"]
export type TeamRole = components["schemas"]["TeamRole"]
export type TeamMember = components["schemas"]["TeamMember"]
export type TeamMemberList = components["schemas"]["TeamMemberList"]
export type TeamsPage = components["schemas"]["TeamsPage"]
export type TeamCreateRequest = components["schemas"]["TeamCreateRequest"]
export type TeamPatchRequest = components["schemas"]["TeamPatchRequest"]
export type TeamDisbandRequest = components["schemas"]["TeamDisbandRequest"]
export type TeamOwnershipTransferRequest = components["schemas"]["TeamOwnershipTransferRequest"]
export type TeamApplication = components["schemas"]["TeamApplication"]
export type TeamApplicationStatus = components["schemas"]["TeamApplicationStatus"]
export type TeamApplicationScope = components["schemas"]["TeamApplicationScope"]
export type TeamApplicationDecision = components["schemas"]["TeamApplicationDecision"]
export type TeamApplicationCreateRequest = components["schemas"]["TeamApplicationCreateRequest"]
export type TeamApplicationDecisionRequest = components["schemas"]["TeamApplicationDecisionRequest"]
export type TeamApplicationsPage = components["schemas"]["TeamApplicationsPage"]
export type TeamBadgeCounts = components["schemas"]["TeamBadgeCounts"]
export type TeamStatistics = components["schemas"]["TeamStatistics"]

export type TeamsQuery = NonNullable<operations["getTeams"]["parameters"]["query"]>
export type TeamApplicationsQuery = NonNullable<
  operations["getTeamApplications"]["parameters"]["query"]
>

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

const csrf = (): { header: { "X-CSRF-Token": string } } => ({
  header: { "X-CSRF-Token": currentCsrfToken() },
})

/** 团队列表：游标分页；keyword 忽略前后空白、大小写不敏感；status 缺省 ACTIVE */
export const listTeams = async (query: TeamsQuery = {}): Promise<ApiResult<TeamsPage>> => {
  const { data, response } = await client.GET("/api/teams", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/**
 * 我的团队（一人一队）：契约没有 mine 过滤参数，按 created_at 倒序翻页找 my_role，找到即停。
 * 成员身份是用户级事实，与当前页/搜索无关；调用方只在刷新时取，翻页不重算。
 */
export const findMyTeam = async (): Promise<ApiResult<Team | null>> => {
  let cursor: string | undefined
  for (;;) {
    const query: TeamsQuery = { limit: 100, ...(cursor ? { cursor } : {}) }
    const { data, response } = await client.GET("/api/teams", { params: { query } })
    const problem = problemOf(response, data)
    if (problem || !data) return fail(problem ?? toProblem(data, response.status))
    const mine = (data.items ?? []).find(
      (team) => team.my_role === "LEADER" || team.my_role === "MEMBER",
    )
    if (mine) return ok(mine)
    const next = nextCursorOf(data)
    if (!next || next === cursor) return ok(null)
    cursor = next
  }
}

/** 团队详情：登录态均可读（教师只读）；含当前用户 my_role */
export const getTeam = async (id: string): Promise<ApiResult<Team>> => {
  const { data, response } = await client.GET("/api/teams/{id}", { params: { path: { id } } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 建队：建队者自动成为 LEADER；一人一队 / 队名重复 409 ALREADY_EXISTS；教师 403 */
export const createTeam = async (body: TeamCreateRequest): Promise<ApiResult<Team>> => {
  const { data, response } = await client.POST("/api/teams", { params: csrf(), body })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 修改团队：组长/管理员；改名冲突 409 ALREADY_EXISTS；已解散 409 FAILED_PRECONDITION */
export const patchTeam = async (id: string, body: TeamPatchRequest): Promise<ApiResult<Team>> => {
  const { data, response } = await client.PATCH("/api/teams/{id}", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 解散：confirm_name 必须与当前队名完全一致，否则 422 UNPROCESSABLE */
export const disbandTeam = async (id: string, confirmName: string): Promise<ApiResult<Team>> => {
  const { data, response } = await client.POST("/api/teams/{id}/disband", {
    params: { path: { id }, ...csrf() },
    body: { confirm_name: confirmName },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 成员列表（≤10，不分页；不含学号/邮箱） */
export const listTeamMembers = async (id: string): Promise<ApiResult<TeamMemberList>> => {
  const { data, response } = await client.GET("/api/teams/{id}/members", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 移出成员（组长/管理员；不能移出组长 409；成功 204） */
export const removeTeamMember = async (id: string, userId: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/teams/{id}/members/{userId}", {
    params: { path: { id, userId }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/** 退出团队（本人；组长必须先转让 409；成功 204） */
export const leaveTeam = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.POST("/api/teams/{id}/leave", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/** 转让队长：to_user_id 必须是本队成员；返回更新后的 Team */
export const transferTeamOwnership = async (
  teamId: string,
  toUserId: string,
): Promise<ApiResult<Team>> => {
  const { data, response } = await client.POST("/api/team-ownership-transfers", {
    params: csrf(),
    body: { team_id: teamId, to_user_id: toUserId },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 申请列表：MINE=我发出的（缺省）；REVIEW=待我审批（组长=本队；管理员=全部；教师 403） */
export const listTeamApplications = async (
  query: TeamApplicationsQuery = {},
): Promise<ApiResult<TeamApplicationsPage>> => {
  const { data, response } = await client.GET("/api/team-applications", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 申请入队：重复 PENDING 409 ALREADY_EXISTS；一人一队/满员/已解散 409 FAILED_PRECONDITION；教师 403 */
export const createTeamApplication = async (
  body: TeamApplicationCreateRequest,
): Promise<ApiResult<TeamApplication>> => {
  const { data, response } = await client.POST("/api/team-applications", {
    params: csrf(),
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 撤回申请（本人；仅 PENDING，否则 409；成功 204） */
export const withdrawTeamApplication = async (id: string): Promise<ApiResult<true>> => {
  const { data, response } = await client.DELETE("/api/team-applications/{id}", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem) return fail(problem)
  if (response.status !== 204) return fail(toProblem(data, response.status))
  return ok(true)
}

/** 审批：仅 PENDING 可审；通过时后端锁队行重新数人数（满员 409）；返回更新后的申请 */
export const decideTeamApplication = async (
  id: string,
  decision: TeamApplicationDecision,
  reason?: string,
): Promise<ApiResult<TeamApplication>> => {
  const body: TeamApplicationDecisionRequest = { decision }
  const trimmed = (reason ?? "").trim()
  if (trimmed) body.reason = trimmed
  const { data, response } = await client.PATCH("/api/team-applications/{id}", {
    params: { path: { id }, ...csrf() },
    body,
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 标记申请结果已读（申请人清红点；幂等） */
export const markTeamApplicationViewed = async (
  id: string,
): Promise<ApiResult<TeamApplication>> => {
  const { data, response } = await client.POST("/api/team-applications/{id}/viewed", {
    params: { path: { id }, ...csrf() },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 团队统计（OJD）：members/total_ac/week_ac/avg_ac/active_members；已解散仍可查历史 */
export const getTeamStatistics = async (id: string): Promise<ApiResult<TeamStatistics>> => {
  const { data, response } = await client.GET("/api/teams/{id}/statistics", {
    params: { path: { id } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 团队红点：组长=待审批数；非组长=我的申请已处理未读数（教师恒 0） */
export const getTeamBadgeCounts = async (): Promise<ApiResult<TeamBadgeCounts>> => {
  const { data, response } = await client.GET("/api/team-badge-counts")
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}
