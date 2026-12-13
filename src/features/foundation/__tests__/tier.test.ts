/**
 * 枫零基金纯逻辑单测：档位匹配、金额格式化、匿名展示、台账汇总、鸣谢分组。
 *
 * 只锁数据语义（门槛、怎么算、匿名不泄露），不锁组件结构，也不锁匿名展示的化名文本；
 * 档位一律取 data.ts 的真实 TIERS，不在测试里另造一套假档位。
 */
import { describe, expect, it } from "vitest"
import { DEMO_SPONSORS, TIERS } from "../data"
import {
  displayName,
  formatAmount,
  formatSignedAmount,
  groupSponsorsByTier,
  summarizeLedger,
  tierForAmount,
} from "../tier"
import type { ExpenseEntry, SponsorEntry } from "../types"

const sponsor = (over: Partial<SponsorEntry>): SponsorEntry => ({
  id: "s",
  name: "张三",
  tierKey: "ganjiang",
  amount: 10,
  anonymous: false,
  createdAt: "2026-01-01",
  status: "CONFIRMED",
  ...over,
})

const expense = (amount: number): ExpenseEntry => ({
  id: "e",
  category: "SERVER",
  amount,
  description: "",
  operator: "",
  occurredAt: "2026-01-01",
})

describe("tierForAmount（真实档位表）", () => {
  it("每个档位在自己的门槛上命中自己，门槛减一元落回前一档", () => {
    const sorted = [...TIERS].sort((a, b) => a.threshold - b.threshold)
    sorted.forEach((tier, index) => {
      expect(tierForAmount(tier.threshold, TIERS)?.key, tier.key + " 门槛未命中").toBe(tier.key)
      const previous = sorted[index - 1] ?? null
      expect(tierForAmount(tier.threshold - 1, TIERS)?.key ?? null, tier.key + " 门槛下一位").toBe(
        previous?.key ?? null,
      )
    })
  })

  it("档位边界不越级：9/10/49/50/199/200/499/500/1999/2000/2001", () => {
    const cases: Array<[number, string | null]> = [
      [9, null],
      [10, "ganjiang"],
      [49, "ganjiang"],
      [50, "jiaoqiao"],
      [199, "jiaoqiao"],
      [200, "mailu"],
      [499, "mailu"],
      [500, "fenglin"],
      [1999, "fenglin"],
      [2000, "tengwang"],
      [2001, "tengwang"],
    ]
    for (const [amount, key] of cases) {
      expect(tierForAmount(amount, TIERS)?.key ?? null, amount + " 元").toBe(key)
    }
  })

  it("不足最低档与非法金额返回 null", () => {
    expect(tierForAmount(0, TIERS)).toBeNull()
    expect(tierForAmount(-1, TIERS)).toBeNull()
    expect(tierForAmount(Number.NaN, TIERS)).toBeNull()
  })
})

describe("formatAmount（既有口径）", () => {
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

describe("formatSignedAmount（台账余额，用户可见口径）", () => {
  it("负数保留负号，不塌成 ¥0", () => {
    expect(formatSignedAmount(-20)).toBe("-¥20")
    expect(formatSignedAmount(-1234)).toBe("-¥1,234")
  })

  it("正数与零沿用 formatAmount 同口径", () => {
    expect(formatSignedAmount(450)).toBe(formatAmount(450))
    expect(formatSignedAmount(0)).toBe(formatAmount(0))
  })
})

describe("displayName（匿名不泄露真名）", () => {
  it("匿名输出非空、不含真名，且同一匿名在两处取值一致", () => {
    const first = displayName({ name: "张三", anonymous: true })
    const second = displayName({ name: "李四", anonymous: true })
    expect(first.length).toBeGreaterThan(0)
    expect(first).not.toContain("张三")
    expect(second).not.toContain("李四")
    expect(second).toBe(first)
  })

  it("非匿名显示登记名", () => {
    expect(displayName({ name: "张三", anonymous: false })).toBe("张三")
  })
})

describe("summarizeLedger（收入只算已确认赞助）", () => {
  it("PENDING / REFUNDED 不计收入", () => {
    const result = summarizeLedger(
      [
        sponsor({ amount: 100 }),
        sponsor({ amount: 50, status: "PENDING" }),
        sponsor({ amount: 30, status: "REFUNDED" }),
      ],
      [],
    )
    expect(result).toEqual({ income: 100, expense: 0, balance: 100 })
  })

  it("支出累加，余额为收入减支出", () => {
    const result = summarizeLedger([sponsor({ amount: 500 })], [expense(120), expense(180)])
    expect(result).toEqual({ income: 500, expense: 300, balance: 200 })
  })

  it("支出大于收入时余额为负", () => {
    expect(summarizeLedger([sponsor({ amount: 100 })], [expense(120)]).balance).toBe(-20)
  })
})

describe("groupSponsorsByTier（档位序 + 空组省略）", () => {
  it("按档位表顺序分组，不按录入顺序；空档位整组省略", () => {
    const groups = groupSponsorsByTier(
      [sponsor({ id: "high", tierKey: "tengwang", amount: 2000 }), sponsor({ id: "low" })],
      TIERS,
    )
    // 先录入最高档，分组仍按档位表从低到高；中间的 mailu / fenglin 没有记录，整组省略
    expect(groups.map((group) => group.tier.key)).toEqual(["ganjiang", "tengwang"])
    expect(groups[0]?.sponsors.map((item) => item.id)).toEqual(["low"])
    expect(groups[1]?.sponsors.map((item) => item.id)).toEqual(["high"])
  })

  it("未确认赞助不进鸣谢墙，只有未确认记录的档位不出现", () => {
    const groups = groupSponsorsByTier(
      [sponsor({ id: "pending", tierKey: "tengwang", status: "PENDING" }), sponsor({ id: "ok" })],
      TIERS,
    )
    expect(groups.map((group) => group.tier.key)).toEqual(["ganjiang"])
    expect(groups[0]?.sponsors).toHaveLength(1)
  })

  it("真实示例数据：每笔已确认赞助恰好出现一次", () => {
    const grouped = groupSponsorsByTier(DEMO_SPONSORS, TIERS).flatMap((group) =>
      group.sponsors.map((item) => item.id),
    )
    const confirmed = DEMO_SPONSORS.filter((item) => item.status === "CONFIRMED").map(
      (item) => item.id,
    )
    expect(grouped.sort()).toEqual(confirmed.sort())
  })
})
