/**
 * 首页仪表盘取数（OJD）。
 *
 * 契约（private.yaml #/components/schemas/UserStatistics）只给三数：
 * - solved_problems：该周期的已解决题数（TODAY / WEEK / CAREER 由后端按 Asia/Shanghai 算好）；
 * - ac_submits：该周期的 AC 次数；
 * - submits：该周期的提交次数。
 *
 * CAREER 三数含力扣（平台快照）；窗口三数不含（力扣无流水，见 availability.excluded_platforms），
 * 因此生涯数字必须单独请求 CAREER —— 窗口响应里的 solved_problems 只代表窗口。
 *
 * 数字全部由 OJD 计算，前端不二次计算；通过率整条链路已删除，前端不再有「AC 率」。
 */
import {
  fetchUserStatistics,
  type ApiResult,
  type Platform,
  type UserStatistics,
} from "@/features/stats"

export interface DashboardMetrics {
  /** 今日已解决题数（period=TODAY 的 solved_problems） */
  todaySolved: number | null
  /** 本周已解决题数（period=WEEK 的 solved_problems） */
  weekSolved: number | null
  /** 生涯已解决题数（period=CAREER 的 solved_problems，含力扣） */
  careerSolved: number | null
  /** 本周提交次数（period=WEEK 的 submits；复用同一次请求，不额外发请求） */
  weekSubmits: number | null
  /** 时间窗 AC/提交排除的平台（力扣没有提交流水），用于显式说明 */
  excludedPlatforms: Platform[]
}

const countOf = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null

const excludedOf = (...responses: Array<UserStatistics | null>): Platform[] => {
  const merged = new Set<Platform>()
  for (const statistics of responses) {
    for (const platform of statistics?.availability?.excluded_platforms ?? []) {
      merged.add(platform)
    }
  }
  return [...merged]
}

/** 仪表盘所需数据：三次后端统计（TODAY / WEEK / CAREER），不做任何前端口径计算。 */
export const fetchDashboardMetrics = async (
  userId: string,
): Promise<ApiResult<DashboardMetrics>> => {
  const [today, week, career] = await Promise.all([
    fetchUserStatistics(userId, "TODAY"),
    fetchUserStatistics(userId, "WEEK"),
    fetchUserStatistics(userId, "CAREER"),
  ])
  const problem = today.problem ?? week.problem ?? career.problem
  if (problem) return { data: null, problem }
  return {
    data: {
      todaySolved: countOf(today.data?.solved_problems),
      weekSolved: countOf(week.data?.solved_problems),
      careerSolved: countOf(career.data?.solved_problems),
      weekSubmits: countOf(week.data?.submits),
      excludedPlatforms: excludedOf(today.data, week.data, career.data),
    },
    problem: null,
  }
}
