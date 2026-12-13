/**
 * 枫零基金纯展示逻辑：档位匹配、金额格式化、匿名展示、台账汇总、鸣谢分组。
 *
 * 只做前端展示计算，不计算赞助规则、不写入任何存储；真实记录以后端为准。
 * 全部函数为纯函数，便于单测。
 */
import type { ExpenseEntry, FundingTier, SponsorEntry } from "./types"

/** 累计金额映射到当前档位：返回满足门槛的最高档；不足最低档返回 null。 */
export const tierForAmount = (amount: number, tiers: FundingTier[]): FundingTier | null => {
  if (!Number.isFinite(amount)) return null
  const sorted = [...tiers].sort((a, b) => b.threshold - a.threshold)
  return sorted.find((tier) => amount >= tier.threshold) ?? null
}

/** 金额格式化：四舍五入到整元、千分位、前缀「¥」；非法值按 0。 */
export const formatAmount = (yuan: number): string => {
  const safe = Number.isFinite(yuan) ? Math.max(0, Math.round(yuan)) : 0
  return `¥${safe.toLocaleString("zh-CN")}`
}

/**
 * 带符号金额（台账余额）：正数同 formatAmount，负数保留「-」。
 *
 * formatAmount 只表达金额绝对值（非法 / 负数按 0），余额必须走这里，
 * 否则 -20 会显示成 ¥0，把「超支」掩盖成「刚好用完」。
 */
export const formatSignedAmount = (yuan: number): string => {
  const rounded = Number.isFinite(yuan) ? Math.round(yuan) : 0
  return rounded < 0 ? `-${formatAmount(-rounded)}` : formatAmount(rounded)
}

/** 鸣谢展示名：匿名统一显示「匿名同行者」，避免泄露真名。 */
export const displayName = (entry: Pick<SponsorEntry, "name" | "anonymous">): string =>
  entry.anonymous ? "匿名同行者" : entry.name

/** 台账汇总：收入、支出、余额（收入只统计已确认赞助）。 */
export interface LedgerSummary {
  income: number
  expense: number
  balance: number
}

export const summarizeLedger = (
  sponsors: Array<Pick<SponsorEntry, "amount" | "status">>,
  expenses: Array<Pick<ExpenseEntry, "amount">>,
): LedgerSummary => {
  const income = sponsors
    .filter((item) => item.status === "CONFIRMED")
    .reduce((sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0), 0)
  const expense = expenses.reduce(
    (sum, item) => sum + (Number.isFinite(item.amount) ? item.amount : 0),
    0,
  )
  return { income, expense, balance: income - expense }
}

/** 鸣谢墙分组：按档位表顺序分组，空组不展示，只展示已确认赞助。 */
export const groupSponsorsByTier = (
  sponsors: SponsorEntry[],
  tiers: FundingTier[],
): Array<{ tier: FundingTier; sponsors: SponsorEntry[] }> =>
  tiers
    .map((tier) => ({
      tier,
      sponsors: sponsors.filter(
        (sponsor) => sponsor.tierKey === tier.key && sponsor.status === "CONFIRMED",
      ),
    }))
    .filter((group) => group.sponsors.length > 0)
