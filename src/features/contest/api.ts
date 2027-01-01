/**
 * 比赛/赛历传输层。
 *
 * - GET /api/contests：phase/platform/user_id + keyset cursor
 * - GET /api/contests/{id}/matrix：站内榜（每题 AC 人数 + 个人 AC + 站内排名）
 *   **官方名次 nullable**：official_rank_available=false 时 official_rank 为 null 而非 0
 * - GET /api/contest-calendar：平台赛历（区间/平台/phase + keyset cursor）
 */
import { client } from "@/shared/api/client"
import { call, type ApiResult } from "@/shared/api/call"
import type { components, operations } from "@/api/gen/types"

export type Contest = components["schemas"]["Contest"]
export type ContestsPage = components["schemas"]["ContestsPage"]
export type ContestPhase = components["schemas"]["ContestPhase"]
export type ContestMatrix = components["schemas"]["ContestMatrix"]
export type ContestMatrixRow = components["schemas"]["ContestMatrixRow"]
export type ContestMatrixProblem = components["schemas"]["ContestMatrixProblem"]
export type CalendarEntry = components["schemas"]["CalendarEntry"]
export type ContestCalendarPage = components["schemas"]["ContestCalendarPage"]
export type ContestsQuery = NonNullable<operations["getContests"]["parameters"]["query"]>
export type CalendarQuery = NonNullable<operations["getContestCalendar"]["parameters"]["query"]>

export type { ApiResult }

export const fetchContests = async (query: ContestsQuery): Promise<ApiResult<ContestsPage>> =>
  call(await client.GET("/api/contests", { params: { query } }))

export const fetchContestMatrix = async (id: string): Promise<ApiResult<ContestMatrix>> =>
  call(await client.GET("/api/contests/{id}/matrix", { params: { path: { id } } }))

export const fetchContestCalendar = async (
  query: CalendarQuery,
): Promise<ApiResult<ContestCalendarPage>> =>
  call(await client.GET("/api/contest-calendar", { params: { query } }))
