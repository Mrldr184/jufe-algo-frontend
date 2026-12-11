/**
 * 统计可用性（availability）与 null 语义 —— W3e 最容易被顺手写坏的地方。
 *
 * 契约事实（08 §2.10「力扣例外」）：
 * - 六平台都有**三数**（已解决题数 / AC 次数 / 提交次数），生涯口径含力扣；
 * - 力扣只有平台快照，**没有提交流水、没有每日 AC 明细**：缺席的是时间窗三数、
 *   热力图与最近提交列表，所以「仅汇总」只出现在流水 / 热力图这两处；
 * - 未绑定平台的三数是 **null 而不是 0**，UI 显示「—」。绝不把 null 兜底成 0
 *   （0 意味着"真的没有做题"，与"没有这项数据"是两件事）。
 *
 * 本文件是这条语义的唯一真相源；页面/组件只调用这里，不自己写 Number(x ?? 0)。
 */
import type { StatisticsAvailability } from "./api"
import { AGGREGATE_ONLY_TEXT, nullableCountText, UNAVAILABLE_TEXT } from "@/shared/utils/nullable"

// 通用 null 语义在 shared/utils/nullable.ts（全站唯一真相源）；这里保留同名再导出，
// 让统计相关页面继续从 availability 取值，而比赛/排行等其它域可以直接用 shared 版本。
export { AGGREGATE_ONLY_TEXT, nullableCountText, UNAVAILABLE_TEXT }

/** 哪些平台被排除在时间窗/日聚合之外（availability.excluded_platforms） */
export const excludedPlatformLabels = (
  availability: StatisticsAvailability | null | undefined,
  labelOf: (platform: string) => string,
): string[] => (availability?.excluded_platforms ?? []).map((platform) => labelOf(platform))

/**
 * 窗口/日聚合的口径说明（08：UI 必须给「力扣没有流水，窗口与明细不含力扣」的说明）。
 * 只讲缺席的范围，不再说「仅生涯汇总」——生涯三数是全平台齐全的。
 * 学生可见文案不用实现词（「时间窗」在文案门禁的禁用词里），说「今日/本周」。
 * 没有任何排除时返回空串（不硬塞提示）。
 */
export const availabilityNote = (
  availability: StatisticsAvailability | null | undefined,
  labelOf: (platform: string) => string,
): string => {
  const labels = excludedPlatformLabels(availability, labelOf)
  if (!labels.length) return ""
  return labels.join("、") + "没有提交流水：今日/本周的统计与每日明细不含这些平台。"
}

/**
 * 热力图 AC 模式的可用性：
 * day.ac 为 null 表示 AC 明细不可得（力扣采样），此时必须显示「仅汇总」而不是 0。
 */
export const heatmapAcUnavailable = (
  availability: StatisticsAvailability | null | undefined,
): boolean => availability?.ac_detail_available === false
