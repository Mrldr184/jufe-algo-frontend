/**
 * features/foundation 公共出口（pages 只允许 import 本文件）。
 *
 * 枫零基金：赞助档位、鸣谢墙、经费公示。本期 MVP 用 data.ts 的示例数据，
 * 接入后端契约后由 feature 的数据源替换，页面与组件接口不变。
 */
export { default as FundingIntro } from "./components/FundingIntro.vue"
export { default as TierCards } from "./components/TierCards.vue"
export { default as SponsorWall } from "./components/SponsorWall.vue"
export { default as LedgerTable } from "./components/LedgerTable.vue"
export { TIERS, DEMO_SPONSORS, DEMO_EXPENSES, FUNDING_PURPOSES, IS_DEMO } from "./data"
export { EXPENSE_CATEGORY_LABEL, SPONSOR_STATUS_LABEL } from "./constants"
export {
  tierForAmount,
  formatAmount,
  formatSignedAmount,
  displayName,
  summarizeLedger,
  groupSponsorsByTier,
} from "./tier"
export { useFoundationLedger, type FoundationLedger } from "./useFoundationLedger"
export type {
  FundingTier,
  SponsorEntry,
  SponsorStatus,
  ExpenseEntry,
  ExpenseCategory,
  Tone,
} from "./types"
export type { LedgerSummary } from "./tier"
