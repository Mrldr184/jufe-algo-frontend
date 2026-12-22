/**
 * features/stats 的传输层（OJD）：个人统计 / 热力图 / 平台维度。
 *
 * 契约要点（《统计怎么算》 + 生成类型）：
 * - 三数词表固定：已解决题数 solved_problems / AC 次数 ac_submits / 提交次数 submits；
 *   CAREER 三数含力扣（来自平台快照），窗口三数不含（力扣无流水）。
 * - 力扣**没有提交流水**：availability.submit_history_available=false，时间窗/热力图/
 *   最近提交不含力扣；这些维度的字段是 **null 而不是 0**。
 * - 本层只搬运数据，不做任何 null→0 的兜底（那是展示层要显式区分的语义）。
 */
import { client, problemOf } from "@/shared/api/client"
import { toProblem, type Problem } from "@/shared/api/problem"
import type { components, operations } from "@/api/gen/types"

export type UserStatistics = components["schemas"]["UserStatistics"]
export type UserStatisticsOverview = components["schemas"]["UserStatisticsOverview"]
export type StatisticsPeriodComparison = components["schemas"]["StatisticsPeriodComparison"]
export type StatisticsChangeDirection = components["schemas"]["StatisticsChangeDirection"]
export type StatsPeriod = components["schemas"]["StatsPeriod"]
export type StatisticsAvailability = components["schemas"]["StatisticsAvailability"]
export type Heatmap = components["schemas"]["Heatmap"]
export type HeatmapDay = components["schemas"]["HeatmapDay"]
export type HeatmapMode = components["schemas"]["HeatmapMode"]
export type PlatformStatistics = components["schemas"]["PlatformStatistics"]
export type PlatformStatisticsList = components["schemas"]["PlatformStatisticsList"]
export type ClassStatistics = components["schemas"]["ClassStatistics"]
export type ClassMemberRow = components["schemas"]["ClassMemberRow"]
export type DailyActivityPoint = components["schemas"]["DailyActivityPoint"]
export type ClassTeamSummary = components["schemas"]["ClassTeamSummary"]
export type Platform = components["schemas"]["Platform"]
export type Verdict = components["schemas"]["Verdict"]
export type Submission = components["schemas"]["Submission"]
export type SubmissionsPage = components["schemas"]["SubmissionsPage"]
export type SubmissionAvailability = components["schemas"]["SubmissionAvailability"]
export type SubmissionsQuery = NonNullable<operations["getSubmissions"]["parameters"]["query"]>
export type AchievementItem = components["schemas"]["AchievementItem"]
export type AchievementsResponse = components["schemas"]["AchievementsResponse"]

export interface ApiResult<T> {
  data: T | null
  problem: Problem | null
}

const ok = <T>(data: T): ApiResult<T> => ({ data, problem: null })
const fail = <T>(problem: Problem): ApiResult<T> => ({ data: null, problem })

/** 个人统计（period 缺省由后端决定，一般是 CAREER） */
export const fetchUserStatistics = async (
  userId: string,
  period?: StatsPeriod,
): Promise<ApiResult<UserStatistics>> => {
  const { data, response } = await client.GET("/api/users/{id}/statistics", {
    params: { path: { id: userId }, ...(period ? { query: { period } } : {}) },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 热力图（from/to 为 YYYY-MM-DD；mode 默认 SUBMIT） */
/** 主页个人统计总览：生涯两项 + 今日 / 本年 / 本月 / 本周及其上期对比 */
export const fetchUserStatisticsOverview = async (
  userId: string,
): Promise<ApiResult<UserStatisticsOverview>> => {
  const { data, response } = await client.GET("/api/users/{id}/statistics/overview", {
    params: { path: { id: userId } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

export const fetchUserHeatmap = async (
  userId: string,
  range: { from: string; to: string; mode?: HeatmapMode },
): Promise<ApiResult<Heatmap>> => {
  const { data, response } = await client.GET("/api/users/{id}/statistics/heatmap", {
    params: { path: { id: userId }, query: range },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 平台维度统计（逐平台三数；未绑定平台三数为 null，力扣三数来自平台快照） */
export const fetchUserPlatformStats = async (
  userId: string,
): Promise<ApiResult<PlatformStatisticsList>> => {
  const { data, response } = await client.GET("/api/users/{id}/statistics/platforms", {
    params: { path: { id: userId } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 班级统计（P14 班级详情）：汇总 + 成员榜 + 365 天日序列 + 本班团队 */
export const fetchClassStatistics = async (
  classId: string,
): Promise<ApiResult<ClassStatistics>> => {
  const { data, response } = await client.GET("/api/classes/{id}/statistics", {
    params: { path: { id: classId } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 班级基础信息（用于标题/类型；失败不阻塞统计展示） */
export const fetchClassBrief = async (
  classId: string,
): Promise<ApiResult<components["schemas"]["Class"]>> => {
  const { data, response } = await client.GET("/api/classes/{id}", {
    params: { path: { id: classId } },
  })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 提交记录列表（P10）：游标分页；力扣无流水时 items 为空 + availability 说明 */
export const fetchSubmissions = async (
  query: SubmissionsQuery,
): Promise<ApiResult<SubmissionsPage>> => {
  const { data, response } = await client.GET("/api/submissions", { params: { query } })
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}

/** 成就定义 + 当前用户进度（后端是唯一计算者；隐藏未解锁不返回条件/描述）。 */
export const fetchAchievements = async (): Promise<ApiResult<AchievementsResponse>> => {
  const { data, response } = await client.GET("/api/achievements")
  const problem = problemOf(response, data)
  if (problem || !data) return fail(problem ?? toProblem(data, response.status))
  return ok(data)
}
