/**
 * 首页「全站排行榜」取数：复用排行榜公开接口的全站 / 生涯前 10 名。
 * 只保留公开字段（名次 / 姓名 / 已解决题数），不读取或展示学号等隐私字段。
 */
import { fetchRankings, type ApiResult } from "@/features/rank"

export const HOME_RANKING_LIMIT = 10

export interface HomeRankingRow {
  userId: string
  rank: number | null
  name: string
  score: number | null
}

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null

const textOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "")

export const fetchHomeRanking = async (): Promise<ApiResult<HomeRankingRow[]>> => {
  const result = await fetchRankings({
    scope: "GLOBAL",
    period: "CAREER",
    limit: HOME_RANKING_LIMIT,
  })
  if (result.problem) return { data: null, problem: result.problem }
  const items = result.data?.items ?? []
  const rows = items.slice(0, HOME_RANKING_LIMIT).map((item) => {
    const record = item as unknown as Record<string, unknown>
    return {
      userId: textOf(record.user_id),
      rank: finiteOrNull(record.rank),
      // 姓名为空时退回用户名（公开字段），不展示任何学号/邮箱
      name: textOf(record.name) || textOf(record.username) || "—",
      score: finiteOrNull(record.score),
    }
  })
  return { data: rows, problem: null }
}
