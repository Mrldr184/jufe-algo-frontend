/**
 * 枫零基金（赞助与经费公示）领域模型。
 *
 * 本期 MVP 的展示数据来自 data.ts 的静态种子（示例）；接入后端契约后，
 * 由 feature 的 api.ts 把服务端记录映射到这些类型，页面只消费这里的类型。
 */

/**
 * 档位权益色调：只映射到 theme.css 的语义色，页面不写死色值。
 * 由 design-system.css 的 .tone-* 统一实现，由低到高：
 * default（次要文字色）→ ok → warn → accent → strong（主文字色，最高档强调）。
 * 不用 bad：bad 是 WA / 危险语义，不能当荣誉色。
 */
export type Tone = "default" | "ok" | "warn" | "accent" | "strong"

/** 赞助档位（产品定义，不是用户数据）。 */
export interface FundingTier {
  key: string
  /** 档位名（江财化命名） */
  name: string
  /** 累计达到该档位的最低金额（元） */
  threshold: number
  /** 该档位新增权益（高档包含低档，展示时按覆盖关系理解） */
  benefits: string[]
  tone: Tone
}

export type SponsorStatus = "CONFIRMED" | "PENDING" | "REFUNDED"

/** 一条赞助记录（展示层）。anonymous=true 时页面不展示真名。 */
export interface SponsorEntry {
  id: string
  name: string
  tierKey: string
  /**
   * 赞助金额，单位：元（人民币，已四舍五入到整数）。
   * 后端契约若以「分」返回，在 feature/api.ts 里换算成元，页面与组件不感知单位。
   */
  amount: number
  anonymous: boolean
  /** 赞助日期：RFC3339 或仅日期字符串；展示统一走 shared/utils/datetime（YYYY-MM-DD），不直出 ISO。 */
  createdAt: string
  status: SponsorStatus
}

export type ExpenseCategory = "SERVER" | "DOMAIN" | "PRIZE" | "EVENT" | "OTHER"

/** 一条经费支出记录（公开台账）。 */
export interface ExpenseEntry {
  id: string
  category: ExpenseCategory
  /** 支出金额，单位：元（口径同 SponsorEntry.amount）。 */
  amount: number
  description: string
  operator: string
  /** 支出发生日期：RFC3339 或仅日期字符串；展示按 Asia/Shanghai 格式化为 YYYY-MM-DD，不直出 ISO。 */
  occurredAt: string
  /** 凭证链接；为空表示凭证已线下核验但未上传（页面显示「待补」）。 */
  receiptUrl?: string | null
}
