/**
 * 枫零基金枚举文案（仓内惯例：可复用的枚举中文名放 features/<domain>/constants.ts）。
 *
 * 公示页与后台共用同一份表，避免「服务器 / 域名与证书」在两处各写一套叫法。
 */
import type { ExpenseCategory, SponsorStatus } from "./types"

/** 支出分类中文名（唯一来源，页面与后台共用）。 */
export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  SERVER: "服务器",
  DOMAIN: "域名与证书",
  PRIZE: "比赛奖品",
  EVENT: "活动物资",
  OTHER: "其他",
}

/** 赞助状态中文名。 */
export const SPONSOR_STATUS_LABEL: Record<SponsorStatus, string> = {
  CONFIRMED: "已确认",
  PENDING: "待确认",
  REFUNDED: "已退款",
}
