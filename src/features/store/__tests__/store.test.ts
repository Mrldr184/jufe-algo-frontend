/**
 * 文创商店纯逻辑单测：积分格式化、兑换判断、规则完整性。
 */
import { describe, expect, it } from "vitest"
import { MONTHLY_POINT_RULES, POINT_BANDS, STORE_REWARDS } from "../data"
import { canRedeem, formatPoints, missingPoints } from "../format"

describe("积分格式化", () => {
  it("千分位与非法值", () => {
    expect(formatPoints(1234)).toBe("1,234")
    expect(formatPoints(Number.NaN)).toBe("0")
    expect(formatPoints(-5)).toBe("0")
  })
})

describe("兑换判断", () => {
  it("积分足够可兑换，不足不可", () => {
    expect(canRedeem(380, { cost: 200 })).toBe(true)
    expect(canRedeem(380, { cost: 700 })).toBe(false)
  })

  it("差额计算正确", () => {
    expect(missingPoints(380, { cost: 700 })).toBe(320)
    expect(missingPoints(1000, { cost: 200 })).toBe(0)
  })
})

describe("数据完整性", () => {
  it("前十名逐名递减，11~50 分段递减，覆盖前五十", () => {
    expect(MONTHLY_POINT_RULES).toHaveLength(10)
    MONTHLY_POINT_RULES.forEach((rule, index) => {
      expect(rule.rank).toBe(index + 1)
      if (index > 0) expect(rule.points).toBeLessThan(MONTHLY_POINT_RULES[index - 1].points)
    })
    expect(POINT_BANDS).toHaveLength(4)
    POINT_BANDS.forEach((band, index) => {
      if (index > 0) expect(band.points).toBeLessThan(POINT_BANDS[index - 1].points)
    })
    // 前十（10 条）+ 11~50（4 档 × 10 名）= 50 名
    expect(MONTHLY_POINT_RULES.length + POINT_BANDS.length * 10).toBe(50)
  })

  it("商品 id 唯一且积分为正", () => {
    expect(new Set(STORE_REWARDS.map((reward) => reward.id)).size).toBe(STORE_REWARDS.length)
    for (const reward of STORE_REWARDS) expect(reward.cost).toBeGreaterThan(0)
  })
})
