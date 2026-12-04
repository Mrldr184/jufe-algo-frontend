/**
 * F5 排行榜 / 班级详情纯函数（spec §10；URL 可分享、分页、活跃曲线与热力图数据整形）。
 *
 * 约束：
 * - 分享链接统一 /rank?scope=<user|class|team>&id=<id>&window=<career|week>&page=<n>；
 *   scope=class 且 id>0 即班级详情（6 块），scope=team 且 id>0 即队内榜；学生可看所有班级。
 * - 时间窗：career=生涯 / week=本周；分页在客户端完成（后端 60s 缓存 + 内存分页，pageSize≤50）。
 * - 活跃人数曲线用内联 SVG（不引第三方图表库），坐标计算收敛在这里并配单测。
 */
import type { CoreStatisticDailyPoint } from "@/utils/api"
import type { RankWindow } from "@/utils/statistics"
import {
  buildYearHeatmapCells,
  heatmapActiveDays,
  heatmapLongestStreak,
} from "@/components/home/heatmapYear"

/** 列表每页条数（前端分页；后端 pageSize 上限 50 用于拉全量） */
export const RANK_PAGE_SIZE = 20
/** 拉全量榜单时单次请求条数（后端 pageSize 上限 50，超过会被静默截断） */
export const RANK_FETCH_PAGE_SIZE = 50
/** 拉全量榜单的翻页保护上限：40 × 50 = 2000 行，防止后端异常时死循环 */
export const RANK_MAX_FETCH_PAGES = 40

/** 范围下拉的五种视图（前三个是榜单，后两个带目标 id 的详情视图） */
export type RankRange = "user" | "class" | "team" | "class-detail" | "team-detail"

export const RANK_RANGE_OPTIONS: ReadonlyArray<{ value: RankRange; label: string }> = [
  { value: "user", label: "全站用户" },
  { value: "class", label: "全站班级" },
  { value: "team", label: "全站团队" },
  { value: "class-detail", label: "指定班级" },
  { value: "team-detail", label: "指定团队" },
]

export interface RankQueryState {
  range: RankRange
  /** API 的 mode：user / class / team */
  scope: "user" | "class" | "team"
  /** 指定班级 / 团队的目标 id；0 = 全站视图 */
  targetId: number
  window: RankWindow
  page: number
}

const toPositiveInt = (value: unknown): number => {
  const parsed = Math.floor(Number(value))
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
}

/** 解析路由 query → 排行榜视图状态（非法值回落到全站用户 / 生涯 / 第 1 页） */
export const parseRankQuery = (query: Record<string, unknown>): RankQueryState => {
  const scope = String(query.scope || "").toLowerCase()
  const targetId = toPositiveInt(query.id)
  const window: RankWindow = String(query.window || "").toLowerCase() === "week" ? "week" : "career"
  const page = Math.max(1, toPositiveInt(query.page) || 1)
  if (scope === "class") {
    return targetId > 0
      ? { range: "class-detail", scope: "class", targetId, window, page }
      : { range: "class", scope: "class", targetId: 0, window, page }
  }
  if (scope === "team") {
    return targetId > 0
      ? { range: "team-detail", scope: "team", targetId, window, page }
      : { range: "team", scope: "team", targetId: 0, window, page }
  }
  return { range: "user", scope: "user", targetId: 0, window, page }
}

/** 视图状态 → 路由 query（空值省略，保证分享链接干净可读） */
export const rankQueryFor = (state: {
  range: RankRange
  targetId?: number
  window?: RankWindow
  page?: number
}): Record<string, string> => {
  const query: Record<string, string> = {
    scope:
      state.range === "team" || state.range === "team-detail"
        ? "team"
        : state.range === "user"
          ? "user"
          : "class",
  }
  const targetId = toPositiveInt(state.targetId)
  if (targetId > 0 && (state.range === "class-detail" || state.range === "team-detail")) {
    query.id = String(targetId)
  }
  if (state.window === "week") query.window = "week"
  const page = toPositiveInt(state.page)
  if (page > 1) query.page = String(page)
  return query
}

/** 班级类型中文名：admin=行政班 / elective=选班班 */
export const classTypeLabel = (type: unknown): string => {
  const value = String(type || "").toLowerCase()
  if (value === "admin") return "行政班"
  if (value === "elective") return "选班班"
  return "班级"
}

/** 班级类型 → 公共 badge 色类（design-system 的 .badge） */
export const classTypeBadgeClass = (type: unknown): "ac" | "other" => {
  return String(type || "").toLowerCase() === "elective" ? "ac" : "other"
}

/** 秒级时间戳 → 北京时间 MM-DD HH:mm；0 / 非法值「—」 */
export const formatRankDateTime = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const date = new Date(value * 1000 + 8 * 60 * 60 * 1000)
  const month = String(date.getUTCMonth() + 1).padStart(2, "0")
  const day = String(date.getUTCDate()).padStart(2, "0")
  const hour = String(date.getUTCHours()).padStart(2, "0")
  const minute = String(date.getUTCMinutes()).padStart(2, "0")
  return month + "-" + day + " " + hour + ":" + minute
}

/** 总页数（至少 1，便于「第 1 / 1 页」展示） */
export const rankTotalPages = (total: number, pageSize = RANK_PAGE_SIZE): number => {
  const totalValue = Math.max(0, Math.floor(Number(total) || 0))
  const size = Math.max(1, Math.floor(Number(pageSize) || RANK_PAGE_SIZE))
  return Math.max(1, Math.ceil(totalValue / size))
}

/** 客户端分页：page 从 1 开始，越界自动收敛到有效范围 */
export const sliceRankPage = <T>(
  rows: readonly T[],
  page: number,
  pageSize = RANK_PAGE_SIZE,
): T[] => {
  const size = Math.max(1, Math.floor(Number(pageSize) || RANK_PAGE_SIZE))
  const totalPages = Math.max(1, Math.ceil(rows.length / size))
  const current = Math.min(Math.max(1, Math.floor(Number(page) || 1)), totalPages)
  return rows.slice((current - 1) * size, current * size)
}

/** 热力图 + 活跃曲线用的年度数据整形（班级详情 6 块之「热力图」） */
export interface RankHeatmapViewModel {
  year: number
  cells: ReturnType<typeof buildYearHeatmapCells>
  activeDays: number
  longestStreak: number
  totalAc: number
}

export const buildRankHeatmap = (
  dailyAc: readonly CoreStatisticDailyPoint[] | null | undefined,
  year: number,
): RankHeatmapViewModel => {
  const cells = buildYearHeatmapCells(year, dailyAc || [])
  const totalAc = (dailyAc || []).reduce((sum, item) => sum + (Number(item?.count) || 0), 0)
  const parsedYear = Number(year)
  return {
    year: Number.isInteger(parsedYear) && parsedYear > 1970 ? parsedYear : new Date().getFullYear(),
    cells,
    activeDays: heatmapActiveDays(cells),
    longestStreak: heatmapLongestStreak(cells),
    totalAc,
  }
}

/** SVG 活跃人数曲线：viewBox 坐标、折线 path、面积 path、y 轴上限与月份刻度 */
export interface RankActiveChart {
  width: number
  height: number
  linePath: string
  areaPath: string
  maxValue: number
  /** 月份刻度（x 为 viewBox 坐标） */
  monthLabels: Array<{ x: number; text: string }>
  points: Array<{ x: number; y: number; date: string; count: number }>
}

const CHART_WIDTH = 720
const CHART_HEIGHT = 150
const CHART_PAD_X = 8
const CHART_PAD_TOP = 10
const CHART_PAD_BOTTOM = 18

/**
 * 把 dailyActive 序列转成内联 SVG 折线（面积填充）。
 * 空数据返回空 path；单点数据画一条水平线；x 轴首尾贴边、y 轴 0~max 自适应。
 */
export const buildRankActiveChart = (
  data: readonly CoreStatisticDailyPoint[] | null | undefined,
  width = CHART_WIDTH,
  height = CHART_HEIGHT,
): RankActiveChart => {
  const items = (data || []).filter((item) => item && typeof item.date === "string")
  const w = Math.max(60, Math.floor(Number(width) || CHART_WIDTH))
  const h = Math.max(40, Math.floor(Number(height) || CHART_HEIGHT))
  const innerW = Math.max(1, w - CHART_PAD_X * 2)
  const innerH = Math.max(1, h - CHART_PAD_TOP - CHART_PAD_BOTTOM)
  const maxValue = Math.max(1, ...items.map((item) => Math.max(0, Number(item.count) || 0)))
  const count = items.length
  const xOf = (index: number): number => {
    if (count <= 1) return CHART_PAD_X + innerW / 2
    return CHART_PAD_X + (index / (count - 1)) * innerW
  }
  const yOf = (value: number): number =>
    CHART_PAD_TOP + innerH - (Math.max(0, value) / maxValue) * innerH
  const points = items.map((item, index) => ({
    x: Number(xOf(index).toFixed(2)),
    y: Number(yOf(Number(item.count) || 0).toFixed(2)),
    date: item.date,
    count: Math.max(0, Number(item.count) || 0),
  }))
  const linePath =
    points.length === 0
      ? ""
      : points
          .map((point, index) => (index === 0 ? "M " : "L ") + point.x + " " + point.y)
          .join(" ")
  const bottomY = CHART_PAD_TOP + innerH
  const firstPoint = points.length > 0 ? points[0] : null
  const lastPoint = points.length > 0 ? points[points.length - 1] : null
  const areaPath =
    firstPoint && lastPoint
      ? linePath + " L " + lastPoint.x + " " + bottomY + " L " + firstPoint.x + " " + bottomY + " Z"
      : ""
  const monthLabels: Array<{ x: number; text: string }> = []
  let lastMonth = ""
  points.forEach((point) => {
    const month = point.date.slice(0, 7)
    if (month && month !== lastMonth) {
      lastMonth = month
      monthLabels.push({ x: point.x, text: String(Number(point.date.slice(5, 7)) || 0) + "月" })
    }
  })
  return { width: w, height: h, linePath, areaPath, maxValue, monthLabels, points }
}

/** 活跃曲线数据概览：峰值 / 平均值 / 活跃天数（展示在曲线右上角） */
export const rankActiveChartSummary = (
  data: readonly CoreStatisticDailyPoint[] | null | undefined,
): { peak: number; average: number; activeDays: number } => {
  const items = data || []
  const counts = items.map((item) => Math.max(0, Number(item?.count) || 0))
  const peak = counts.length > 0 ? Math.max(...counts) : 0
  const activeDays = counts.filter((value) => value > 0).length
  const sum = counts.reduce((total, value) => total + value, 0)
  const average = counts.length > 0 ? Math.round((sum / counts.length) * 10) / 10 : 0
  return { peak, average, activeDays }
}
