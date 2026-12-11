/**
 * 枫零基金（赞助与经费公示）领域模型。
 *
 * 本期 MVP 的展示数据来自 data.ts 的静态种子（示例）；接入后端契约后，
 * 由 feature 的 api.ts 把服务端记录映射到这些类型，页面只消费这里的类型。
 */

/** 档位权益色调：映射到主题语义色，页面不写死色值。 */
export type Tone = "default" | "ok" | "warn" | "bad" | "accent"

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
  amount: number
  anonymous: boolean
  /** 赞助日期（ISO 8601，仅日期） */
  createdAt: string
  status: SponsorStatus
}

export type ExpenseCategory = "SERVER" | "DOMAIN" | "PRIZE" | "EVENT" | "OTHER"

/** 一条经费支出记录（公开台账）。 */
export interface ExpenseEntry {
  id: string
  category: ExpenseCategory
  amount: number
  description: string
  operator: string
  occurredAt: string
  /** 凭证链接；为空表示凭证已线下核验但未上传 */
  receiptUrl?: string | null
}
