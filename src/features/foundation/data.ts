/**
 * 枫零基金展示数据（MVP 种子）。
 *
 * ⚠️ 档位是产品定义；赞助与支出记录为**示例数据**（虚构化名），只用于前端先把页面跑通。
 * 接入后端契约后，本文件只保留 TIERS / EXPENSE_CATEGORY_LABEL，
 * 记录改由 feature/api.ts 从服务端读取并映射到 types.ts 的模型。
 */
import type {
  ExpenseCategory,
  ExpenseEntry,
  FundingTier,
  SponsorEntry,
  SponsorStatus,
} from "./types"

/** 示例数据标记：页面据此显示「示例数据」提示条。 */
export const IS_DEMO = true

/** 赞助档位（江财化命名，累积权益，高档包含低档）。 */
export const TIERS: FundingTier[] = [
  {
    key: "ganjiang",
    name: "赣江之水",
    threshold: 10,
    benefits: ["鸣谢墙署名（可匿名）"],
    tone: "default",
  },
  {
    key: "jiaoqiao",
    name: "蛟桥同行",
    threshold: 50,
    benefits: ["鸣谢墙署名", "个人资料页「枫零同行者」徽章"],
    tone: "ok",
  },
  {
    key: "mailu",
    name: "麦庐之光",
    threshold: 200,
    benefits: ["鸣谢墙署名", "「枫零同行者」徽章", "鸣谢墙高亮展示"],
    tone: "warn",
  },
  {
    key: "fenglin",
    name: "枫林之友",
    threshold: 500,
    benefits: ["鸣谢墙署名", "「枫零同行者」徽章", "鸣谢墙高亮展示", "年度经费报告致谢"],
    tone: "accent",
  },
  {
    key: "tengwang",
    name: "滕王阁·基石",
    threshold: 2000,
    benefits: [
      "鸣谢墙署名",
      "「枫零同行者」徽章",
      "鸣谢墙高亮展示",
      "年度经费报告致谢",
      "赞助页特别鸣谢位",
    ],
    tone: "bad",
  },
]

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

/** 示例赞助记录（虚构化名，非真实学生信息）。 */
export const DEMO_SPONSORS: SponsorEntry[] = [
  {
    id: "demo-s1",
    name: "栀同学",
    tierKey: "jiaoqiao",
    amount: 50,
    anonymous: false,
    createdAt: "2026-11-20",
    status: "CONFIRMED",
  },
  {
    id: "demo-s2",
    name: "匿名",
    tierKey: "mailu",
    amount: 200,
    anonymous: true,
    createdAt: "2026-11-28",
    status: "CONFIRMED",
  },
  {
    id: "demo-s3",
    name: "枫零校友",
    tierKey: "fenglin",
    amount: 500,
    anonymous: false,
    createdAt: "2026-12-01",
    status: "CONFIRMED",
  },
]

/** 示例支出记录（公开台账）。 */
export const DEMO_EXPENSES: ExpenseEntry[] = [
  {
    id: "demo-e1",
    category: "SERVER",
    amount: 120,
    description: "云服务器续费（12 月）",
    operator: "财务组",
    occurredAt: "2026-12-01",
    receiptUrl: null,
  },
  {
    id: "demo-e2",
    category: "PRIZE",
    amount: 180,
    description: "新生赛奖品",
    operator: "赛事组",
    occurredAt: "2026-11-25",
    receiptUrl: null,
  },
]

/** 资金用途说明（产品文案，非数据）。 */
export const FUNDING_PURPOSES = [
  { title: "服务器", desc: "OJ 数据同步与站点运行" },
  { title: "域名与证书", desc: "HTTPS 与访问稳定性" },
  { title: "比赛奖品", desc: "新生赛、队内赛激励" },
  { title: "活动物资", desc: "集训、宣讲等线下活动" },
]
