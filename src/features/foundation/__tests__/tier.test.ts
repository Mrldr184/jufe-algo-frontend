/**
 * 枫零基金纯逻辑单测：档位匹配、金额格式化、匿名展示、台账汇总、鸣谢分组。
 *
 * 只锁数据语义（谁可见、怎么算、匿名不泄露），不锁组件结构。
 */
import { describe, expect, it } from "vitest"
import {
  displayName,
  formatAmount,
  groupSponsorsByTier,
  summarizeLedger,
  tierForAmount,
} from "../tier"
import type { ExpenseEntry, FundingTier, SponsorEntry } from "../types"

const tiers: FundingTier[] = [
  { key: "a", name: "A", threshold: 10, benefits: [], tone: "default" },
  { key: "b", name: "B", threshold: 50, benefits: [], tone: "ok" },
  { key: "c", name: "C", threshold: 200, benefits: [], tone: "warn" },
]

const sponsor = (over: Partial<SponsorEntry>): SponsorEntry => ({
  id: "s",
  name: "张三",
  tierKey: "a",
  amount: 10,
  anonymous: false,
  createdAt: "2026-01-01",
  status: "CONFIRMED",
  ...over,
})

describe("tierForAmount", () => {
  it("金额达到最高档门槛时返回最高档", () => {
    expect(tierForAmount(200, tiers)?.key).toBe("c")
  })

  it("中间金额返回满足门槛的最高档", () => {
    expect(tierForAmount(99, tiers)?.key).toBe("b")
  })

  it("不足最低档返回 null", () => {
    expect(tierForAmount(9, tiers)).toBeNull()
  })

  it("非法金额返回 null", () => {
    expect(tierForAmount(Number.NaN, tiers)).toBeNull()
  })
})

describe("formatAmount", () => {
  it("整元加千分位与货币符号", () => {
    expect(formatAmount(1234)).toBe("¥1,234")
  })

  it("负数与非法值按 0 处理", () => {
    expect(formatAmount(-5)).toBe("¥0")
    expect(formatAmount(Number.NaN)).toBe("¥0")
  })

  it("小数四舍五入到整元", () => {
    expect(formatAmount(19.6)).toBe("¥20")
  })
})

describe("displayName", () => {
  it("匿名显示统一化名，不泄露真名", () => {
    expect(displayName({ name: "张三", anonymous: true })).toBe("匿名同行者")
  })

  it("非匿名显示原名", () => {
    expect(displayName({ name: "张三", anonymous: false })).toBe("张三")
  })
})

describe("summarizeLedger", () => {
  it("只把已确认赞助计入收入", () => {
    const result = summarizeLedger(
      [sponsor({ amount: 100 }), sponsor({ amount: 50, status: "PENDING" })],
      [],
    )
    expect(result).toEqual({ income: 100, expense: 0, balance: 100 })
  })

  it("余额为收入减支出，可为负", () => {
    const expenses: ExpenseEntry[] = [
      { id: "e", category: "SERVER", amount: 120, description: "", operator: "", occurredAt: "" },
    ]
    expect(summarizeLedger([sponsor({ amount: 100 })], expenses).balance).toBe(-20)
  })
})

describe("groupSponsorsByTier", () => {
  it("按档位顺序分组，且只含已确认赞助", () => {
    const groups = groupSponsorsByTier(
      [
        sponsor({ tierKey: "a" }),
        sponsor({ tierKey: "c" }),
        sponsor({ tierKey: "a", status: "REFUNDED" }),
      ],
      tiers,
    )
    expect(groups.map((group) => group.tier.key)).toEqual(["a", "c"])
    expect(groups[0].sponsors).toHaveLength(1)
  })
})
