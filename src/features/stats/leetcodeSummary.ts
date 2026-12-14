/**
 * 「我的提交」页的力扣汇总条：生涯 AC / 近 24h +K / 上次汇总时间。
 *
 * 契约事实（GET /api/users/{id}/statistics/platforms）：
 * - 未绑定（bound=false）：三数为 null → 整条不出现，未绑定不能显示成 0；
 * - 已绑定但没有快照（observed_at=null）：没有可展示的上次汇总时间 → 整条不出现；
 * - 有快照但没有基线（previous_observed_at/previous_solved/delta_24h 为 null）：
 *   只显示生涯 AC 与上次汇总时间；「+K」只认非 null 的 delta_24h（null 不当 0）。
 *
 * 本文件是这条口径的唯一真相源；页面与组件只调用这里。
 */
import { formatCount, formatDate, formatHourMinute } from "@/shared/utils/datetime"
import { UNAVAILABLE_TEXT } from "./availability"
import type { PlatformStatistics, PlatformStatisticsList } from "./api"

export const LEETCODE_PLATFORM = "LEETCODE"

export interface LeetCodeSummary {
  /** 生涯 AC 原值；未绑定时整条不出现，因此这里只可能是真实数字或 null（快照行缺三数时的防御值） */
  solved: number | null
  solvedText: string
  /** 近 24h 增量；没有基线时为 null，页面据此决定是否显示 +K */
  delta: number | null
  deltaText: string | null
  /** 上次汇总时间的原值（RFC3339，给 data 属性与调试用） */
  observedAt: string
  observedAtText: string
}

const leetcodeRowOf = (platforms: PlatformStatisticsList | null): PlatformStatistics | null =>
  platforms?.items.find((item) => item.platform === LEETCODE_PLATFORM) ?? null

/** 没有基线 = 没有 previous_observed_at；delta_24h 缺失时同样不显示 +K（不兜底成 0）。 */
const deltaOf = (row: PlatformStatistics): number | null => {
  if (row.previous_observed_at === null || row.previous_observed_at === undefined) return null
  return row.delta_24h ?? null
}

const deltaTextOf = (delta: number | null): string | null => {
  if (delta === null) return null
  // 视图按列取 max，delta 不会为负；0 也带符号，读起来才是「近 24h +0」而不是缺省。
  return (delta >= 0 ? "+" : "") + delta.toLocaleString("zh-CN")
}

const observedAtTextOf = (observedAt: string): string => {
  const date = formatDate(observedAt, "")
  if (!date) return UNAVAILABLE_TEXT
  return date + " " + formatHourMinute(observedAt, "")
}

/**
 * 力扣汇总条的视图模型：返回 null 表示整条不出现（未绑定 / 没有快照 / 列表还没到）。
 * 拆成纯函数，页面只负责拿数据与渲染。
 */
export const leetcodeSummaryOf = (
  platforms: PlatformStatisticsList | null,
): LeetCodeSummary | null => {
  const row = leetcodeRowOf(platforms)
  if (!row || !row.bound || !row.observed_at) return null
  const solved = row.solved ?? null
  const delta = deltaOf(row)
  return {
    solved,
    solvedText: solved === null ? UNAVAILABLE_TEXT : formatCount(solved),
    delta,
    deltaText: deltaTextOf(delta),
    observedAt: row.observed_at,
    observedAtText: observedAtTextOf(row.observed_at),
  }
}
