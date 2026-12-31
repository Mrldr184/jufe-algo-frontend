/** 排行榜展示口径（唯一真相源） */
import type { RankingScope } from "./api"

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

/**
 * 榜单一列的列名：后端 score 字段名不变，含义就是**已解决题数**（榜单 key）。
 * 前端只改文案，不做任何换算。
 */
export const RANK_SCORE_TITLE = "已解决题数"

/**
 * 非法游标（400）的判定：契约里游标是不透明串，后端校验失败直接 400。
 * 前端要能区分「游标坏了」和普通 400（例如 scope/scope_id 组合非法），给不同文案。
 */
export const isInvalidCursorProblem = (
  problem: { status?: number; code?: string } | null,
): boolean => problem?.status === 400 && problem?.code === "INVALID_ARGUMENT"
