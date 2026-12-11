/** 排行榜展示口径（唯一真相源） */
import type { RankingPeriod, RankingScope } from "./api"

export const RANK_SCOPE_TEXT: Record<string, string> = {
  GLOBAL: "全站",
  CLASS: "班级",
  TEAM: "团队",
}

export const rankScopeText = (scope?: string | null): string => {
  const key = typeof scope === "string" ? scope : ""
  return RANK_SCOPE_TEXT[key] ?? (key || "—")
}

/** 范围下拉的文案：这是「我的」视角，不再让人手填 UUID */
export const RANK_SCOPE_OPTION_TEXT: Record<RankingScope, string> = {
  GLOBAL: "全站",
  CLASS: "我的班级",
  TEAM: "我的团队",
}

/** 范围下拉项：value 是接口枚举，scopeId 是选中后要带的 scope_id（全站为空串） */
export interface RankScopeOption {
  value: RankingScope
  label: string
  scopeId: string
}

export const RANK_PERIOD_TEXT: Record<string, string> = {
  CAREER: "生涯",
  WEEK: "本周",
}

export const rankPeriodText = (period?: string | null): string => {
  const key = typeof period === "string" ? period : ""
  return RANK_PERIOD_TEXT[key] ?? (key || "—")
}

export const RANK_SCOPES: RankingScope[] = ["GLOBAL", "CLASS", "TEAM"]
export const RANK_PERIODS: RankingPeriod[] = ["CAREER", "WEEK"]

/**
 * 榜单一列的列名：后端 score 字段名不变，含义就是**已解决题数**（榜单 key）。
 * 前端只改文案，不做任何换算。
 */
export const RANK_SCORE_TITLE = "已解决题数"

/** 无名次/无周增量时的统一占位由 shared/utils/nullable 提供；这里只做文案 */
export const RANK_EMPTY_TITLE = "排行榜暂无数据"
export const RANK_EMPTY_DESC = "榜单每小时刷新；刚绑定的账号要等下一次同步后才有分数"

/**
 * 非法游标（400）的判定：契约里游标是不透明串，后端校验失败直接 400。
 * 前端要能区分「游标坏了」和普通 400（例如 scope/scope_id 组合非法），给不同文案。
 */
export const isInvalidCursorProblem = (
  problem: { status?: number; code?: string } | null,
): boolean => problem?.status === 400 && problem?.code === "INVALID_ARGUMENT"
