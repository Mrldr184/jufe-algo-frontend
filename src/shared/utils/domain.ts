/**
 * 共享领域模型（无传输层依赖）。
 *
 * 传输转换只在 features/<domain>/api.ts 内做，纯函数层（shared/utils）只依赖这里的领域模型，
 * 不 import 生成类型或 HTTP 客户端。
 */

/** 力扣生涯/近期提交行（对齐 《统计怎么算》 力扣例外口径） */
export interface SubmitLogItem {
  id?: number | string
  submitId?: number | string
  platform?: string
  problem?: string
  status?: string
  time?: number | string
  [key: string]: unknown
}

/** 周期窗口计数（《统计怎么算》 指标口径的窗口键，含本周/上周/本月/上月） */
export interface PeriodCounts {
  today?: number
  week?: number
  thisWeek?: number
  lastWeek?: number
  month?: number
  thisMonth?: number
  lastMonth?: number
  year?: number
  career?: number
  total?: number
  [key: string]: unknown
}

/** 周期统计（submit/ac 各窗口计数 + 最近提交） */
export interface PeriodStatistic {
  submit?: PeriodCounts
  ac?: PeriodCounts
  recentLogs?: SubmitLogItem[]
  [key: string]: unknown
}

/** 每日提交/AC 点（热力图、活跃曲线的输入；date 为 Asia/Shanghai 日期键） */
export interface DailyPoint {
  date: string
  count: number
  [key: string]: unknown
}

/** 排行榜时间窗：生涯 / 本周 */
export type RankWindow = "career" | "week"
