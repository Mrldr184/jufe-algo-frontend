/** 比赛/赛历展示口径（唯一真相源） */
import type { Contest, ContestPhase } from "./api"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText, officialRankText } from "@/shared/utils/nullable"

export const CONTEST_PHASE_TEXT: Record<string, string> = {
  UPCOMING: "未开始",
  RUNNING: "进行中",
  FINISHED: "已结束",
}

export const contestPhaseText = (phase?: string | null): string => {
  const key = typeof phase === "string" ? phase : ""
  return CONTEST_PHASE_TEXT[key] ?? (key || "—")
}

export const contestPhaseTone = (phase?: string | null): "ok" | "wait" | "none" => {
  switch (phase) {
    case "RUNNING":
      return "ok"
    case "UPCOMING":
      return "wait"
    default:
      return "none"
  }
}

export const CONTEST_PHASES: ContestPhase[] = ["UPCOMING", "RUNNING", "FINISHED"]

export const contestDurationText = (startAt?: string | null, endAt?: string | null): string => {
  if (!startAt || !endAt) return "—"
  const start = new Date(startAt).getTime()
  const end = new Date(endAt).getTime()
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return "—"
  const minutes = Math.round((end - start) / 60000)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours > 0 ? hours + " 小时 " + rest + " 分" : rest + " 分"
}

/** 官方名次说明：不可得时 UI 必须显示「—」，不能写 0 */
export const OFFICIAL_RANK_UNAVAILABLE_NOTE = "该平台不提供官方名次（只显示站内排名）"

/** 比赛起止时间：沿用全站上海口径的 MM-DD HH:mm，缺结束时间时只展示开始时间。 */
export const contestTimeRangeText = (startAt?: string | null, endAt?: string | null): string => {
  const start = formatMonthDayTime(startAt)
  const end = formatMonthDayTime(endAt)
  if (!endAt || end === "—") return start
  return start + " — " + end
}

/** 后端 scope=ALL 时 rank / ac_count 只填当前用户自己的成绩；两者都为 null 表示未参加。 */
export const hasContestParticipation = (contest: Pick<Contest, "rank" | "ac_count">): boolean =>
  (contest.rank !== null && contest.rank !== undefined) ||
  (contest.ac_count !== null && contest.ac_count !== undefined)

/** 题数只在 total_count 已知时展示；null / 非法值不冒充 0。 */
export const contestTotalCountText = (total?: number | null): string => {
  if (total === null || total === undefined) return ""
  if (typeof total !== "number" || !Number.isFinite(total)) return ""
  return "共 " + total + " 题"
}

export const contestRankText = (rank?: number | null): string => {
  const text = officialRankText(rank)
  return text === "—" ? text : "第 " + text + " 名"
}

export const contestAcText = (acCount?: number | null): string => {
  const text = nullableCountText(acCount)
  return text === "—" ? text : text + " 题"
}
