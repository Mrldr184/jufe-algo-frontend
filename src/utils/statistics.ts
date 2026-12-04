/**
 * 数据统计页纯函数工具：排行榜行映射、热力图日期参数与 dataZoom 区间计算。
 *
 * 抽离为纯函数便于 vitest 单测；Statistics.vue 只负责请求与渲染，UI 外观不变。
 * 排行榜数据来自后端 GET /v1/core/statistic/ranking（一次聚合，替代逐用户 N+1 请求）。
 */
import type { CoreStatisticRankingItem } from "@/utils/api"
import { buildShanghaiDateRange, formatShanghaiDate, MAX_HEATMAP_DAYS } from "@/utils/date"
import { buildTrainingStatuses, type TrainingStatusBadge } from "@/utils/trainingStatus"

/** 排名字表格一行（字段与原 Statistics.vue 本地结构保持一致，模板无需改动）。 */
export interface RankingTableRow {
  rank: number
  id: number
  avatar: string
  name: string
  subText: string
  acTotal: number
  submitTotal: number
  lastSubmit: string
  members: number
  status?: TrainingStatusBadge
  scoreMembers?: number
  groupId?: number
}

const toNumber = (value: unknown): number => {
  const num = Number(value)
  return Number.isFinite(num) ? num : 0
}

const lastSubmitText = (value: unknown): string => {
  const time = toNumber(value)
  return time > 0 ? String(time) : ""
}

/**
 * 用户排名行映射：补齐 rank、展示名回退、训练状态徽章（period 由后端一次返回）。
 * @param startRank 当前页首行的全局排名（(page-1)*pageSize+1）
 */
export const mapUserRankingRows = (
  items: CoreStatisticRankingItem[],
  startRank = 1,
): RankingTableRow[] => {
  return items.map((item, index) => {
    const rank = startRank + index
    const lastSubmit = lastSubmitText(item.lastSubmitTime)
    return {
      rank,
      id: toNumber(item.userId ?? item.id),
      avatar: item.avatar || "",
      name: item.name || item.username || `用户 ${item.userId ?? item.id}`,
      subText: item.username ? `@${item.username}` : "",
      acTotal: toNumber(item.acCount),
      submitTotal: toNumber(item.submitCount),
      lastSubmit,
      members: 1,
      groupId: toNumber(item.groupId),
      status: buildTrainingStatuses({
        period: item.period ?? null,
        lastSubmit,
        maxCount: 1,
      })[0],
    }
  })
}

/**
 * 团队排名行映射（兼容旧「数据统计」后台页）：B5 起行字段为 teamId/teamName/totalAc/weekAc，
 * 这里优先读新字段，旧 groupId/groupName 仅作历史兜底。
 * @param startRank 当前页首行的全局排名（(page-1)*pageSize+1）
 */
export const mapTeamRankingRows = (
  items: CoreStatisticRankingItem[],
  startRank = 1,
): RankingTableRow[] => {
  return items.map((item, index) => {
    const members = toNumber(item.members)
    return {
      rank: startRank + index,
      id: toNumber(item.teamId ?? item.id ?? item.groupId),
      avatar: item.avatar || "",
      name: item.teamName || item.groupName || item.name || `团队 ${item.teamId ?? item.id}`,
      subText: item.describe || "",
      acTotal: toNumber(item.totalAc ?? item.acCount),
      submitTotal: toNumber(item.submitCount),
      lastSubmit: lastSubmitText(item.lastSubmitTime),
      members,
      scoreMembers: members,
    }
  })
}

/* ------------------------------------------------------------------------- */
/* F5 五维排行榜行（用户 / 班级 / 团队）与排序、分页（spec §10.2 / §10.4）        */
/* ------------------------------------------------------------------------- */

/** 排行榜时间窗：生涯 / 本周（spec §10.1） */
export type RankWindow = "career" | "week"

/** 用户榜行：姓名 + 账号 + 班级/团队（R17 展示用，不展示学号）+ 生涯/本周 AC + 提交 + 最近提交 */
export interface RankUserRow {
  kind: "user"
  rank: number
  id: number
  name: string
  username: string
  avatar: string
  /** 当前行政班（B7：学生/教师/管理员行都可能为空） */
  className: string
  /** 当前选班班（无选班为空） */
  electiveClassName: string
  /** 当前团队（无团队为空） */
  teamName: string
  acTotal: number
  submitTotal: number
  weekAc: number
  lastSubmitTime: number
}

/** 班级榜行：班级 / 类型 / 学期 / 人数 / 合计 AC / 人均 AC / 本周 AC */
export interface RankClassRow {
  kind: "class"
  rank: number
  id: number
  name: string
  classType: string
  term: string
  members: number
  totalAc: number
  avgAc: number
  weekAc: number
}

/** 团队榜行：团队 / 人数 / 合计 AC / 人均 AC / 本周 AC */
export interface RankTeamRow {
  kind: "team"
  rank: number
  id: number
  name: string
  members: number
  totalAc: number
  avgAc: number
  weekAc: number
}

export type RankRow = RankUserRow | RankClassRow | RankTeamRow

const weekAcOf = (item: CoreStatisticRankingItem): number =>
  toNumber(item.period?.ac?.thisWeek ?? item.weekAc)

/** 用户榜行映射（全站 / 班级内 / 团队内共用） */
export const mapUserRankRows = (
  items: CoreStatisticRankingItem[],
  startRank = 1,
): RankUserRow[] => {
  return items.map((item, index) => {
    const userId = toNumber(item.userId ?? item.id)
    return {
      kind: "user",
      rank: startRank + index,
      id: userId,
      name: item.name || item.username || `用户 ${userId}`,
      username: item.username || "",
      avatar: item.avatar || "",
      className: String(item.className || ""),
      electiveClassName: String(item.electiveClassName || ""),
      teamName: String(item.teamName || ""),
      acTotal: toNumber(item.acCount),
      submitTotal: toNumber(item.submitCount),
      weekAc: weekAcOf(item),
      lastSubmitTime: toNumber(item.lastSubmitTime),
    }
  })
}

/** 班级榜行映射（全站班级榜 / 单班过滤） */
export const mapClassRankRows = (
  items: CoreStatisticRankingItem[],
  startRank = 1,
): RankClassRow[] => {
  return items.map((item, index) => {
    const classId = toNumber(item.classId ?? item.id)
    return {
      kind: "class",
      rank: startRank + index,
      id: classId,
      name: item.className || item.name || `班级 ${classId}`,
      classType: String(item.classType || ""),
      term: String(item.term || ""),
      members: toNumber(item.members),
      totalAc: toNumber(item.totalAc ?? item.acCount),
      avgAc: toNumber(item.avgAc),
      weekAc: toNumber(item.weekAc ?? item.period?.ac?.thisWeek),
    }
  })
}

/** 团队榜行映射（全站团队榜 / 单团队过滤） */
export const mapTeamRankRows = (
  items: CoreStatisticRankingItem[],
  startRank = 1,
): RankTeamRow[] => {
  return items.map((item, index) => {
    const teamId = toNumber(item.teamId ?? item.id)
    return {
      kind: "team",
      rank: startRank + index,
      id: teamId,
      name: item.teamName || item.name || `团队 ${teamId}`,
      members: toNumber(item.members),
      totalAc: toNumber(item.totalAc ?? item.acCount),
      avgAc: toNumber(item.avgAc),
      weekAc: toNumber(item.weekAc ?? item.period?.ac?.thisWeek),
    }
  })
}

/** 排序指标：用户=生涯/本周 AC；班级/团队=人均（生涯窗）或本周 AC（本周窗） */
const rankMetricOf = (row: RankRow, window: RankWindow): number => {
  if (row.kind === "user") return window === "week" ? row.weekAc : row.acTotal
  return window === "week" ? row.weekAc : row.avgAc
}

/** 次级排序指标：合计 AC（保证与后端「并列按合计 AC、ID 升序」口径一致） */
const rankTieOf = (row: RankRow): number => (row.kind === "user" ? row.acTotal : row.totalAc)

/**
 * 按时间窗排序并重排 rank（后端默认按生涯排序；本周窗必须前端按 period.ac.thisWeek 重排）。
 * 返回新数组，不修改入参；rank 从 startRank 开始连续编号。
 */
export const sortRankRows = <T extends RankRow>(
  rows: readonly T[],
  window: RankWindow,
  startRank = 1,
): T[] => {
  const sorted = [...rows].sort((left, right) => {
    const metricDiff = rankMetricOf(right, window) - rankMetricOf(left, window)
    if (metricDiff !== 0) return metricDiff
    const tieDiff = rankTieOf(right) - rankTieOf(left)
    if (tieDiff !== 0) return tieDiff
    return left.id - right.id
  })
  return sorted.map((row, index) => ({ ...row, rank: startRank + index }))
}

/** 后端热力图接口要求 YYYY-MM-DD（Asia/Shanghai）；统一由 date.ts 生成，禁止本地拼 YYYYMMDD。 */
export const formatDateParam = (date: Date): string => formatShanghaiDate(date)

export interface HeatmapDateRange {
  startDate: string
  endDate: string
}

/**
 * 热力图请求区间：结束日为上海今天，跨度收敛到 ≤400 天（与后端 maxHeatmapDays 一致）。
 * 旧实现固定从 startYear-01-01 起（2023→今 >1400 天），会被后端直接 400。
 */
export const buildHeatmapRange = (
  now: Date = new Date(),
  maxDays = MAX_HEATMAP_DAYS,
): HeatmapDateRange => buildShanghaiDateRange(now, maxDays)

/**
 * 比率展示（BIZ-07）：分母非法或 ≤0 时显示 "—"，否则保留两位百分比，不出现 NaN/Infinity。
 */
export const formatRatePercent = (part: number, total: number): string => {
  const numerator = Number(part)
  const denominator = Number(total)
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return "—"
  }
  const value = (numerator / denominator) * 100
  return Number.isFinite(value) ? `${value.toFixed(2)}%` : "—"
}

/** 解析 YYYY-MM-DD 为本地当天 00:00 毫秒；非法值返回 0（避免 new Date 得到 NaN 后排序错乱）。 */
export const parseDayStartMs = (value: string): number => {
  const day = String(value || "").slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return 0
  const time = new Date(`${day}T00:00:00`).getTime()
  return Number.isFinite(time) ? time : 0
}

/** 按日期升序排序（不修改入参），非法日期排在最后且保持原有相对顺序。 */
export const sortDailyData = <T extends { date: string }>(items: T[]): T[] => {
  return [...items].sort((a, b) => parseDayStartMs(a.date) - parseDayStartMs(b.date))
}

export interface DataZoomRange {
  startIndex: number
  endIndex: number
  startPercent: number
  endPercent: number
}

/**
 * 计算折线图 dataZoom 默认区间（最近 defaultDays 天）。
 * 空数据时返回 0%..100% 的安全值，避免 dates.length=0 导致 NaN 让 ECharts 报错。
 */
export const calculateDataZoomRange = (datesLength: number, defaultDays = 30): DataZoomRange => {
  const count = Number.isFinite(datesLength) ? Math.max(0, Math.floor(datesLength)) : 0
  if (count === 0) {
    return { startIndex: 0, endIndex: 0, startPercent: 0, endPercent: 100 }
  }
  if (count <= defaultDays) {
    return {
      startIndex: 0,
      endIndex: count - 1,
      startPercent: 0,
      endPercent: ((count - 1) / count) * 100,
    }
  }
  const endIndex = count - 1
  const startIndex = Math.max(0, endIndex - (defaultDays - 1))
  return {
    startIndex,
    endIndex,
    startPercent: (startIndex / count) * 100,
    endPercent: (endIndex / count) * 100,
  }
}

/** x 轴日期格式化（M-D）；非法日期回退为原字符串，避免显示 NaN。 */
export const formatHeatmapAxisDate = (value: string): string => {
  const time = parseDayStartMs(value)
  if (!time) return String(value || "")
  const date = new Date(time)
  return `${date.getMonth() + 1}-${date.getDate()}`
}
