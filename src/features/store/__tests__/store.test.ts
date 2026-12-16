/**
 * 文创商店纯逻辑单测：积分格式化与展示数据不变量。
 */
import { describe, expect, it } from "vitest"
import { MONTHLY_POINT_RULES, POINT_BANDS, STORE_REWARDS } from "../data"
import { formatPoints } from "../format"

describe("积分格式化", () => {
  it("千分位与非法值", () => {
    expect(formatPoints(1234)).toBe("1,234")
    expect(formatPoints(Number.NaN)).toBe("0")
    expect(formatPoints(-5)).toBe("0")
  })
})

describe("展示数据", () => {
  it("月赛逐名积分与分段积分均随名次递减", () => {
    expect(MONTHLY_POINT_RULES.length).toBeGreaterThan(0)
    MONTHLY_POINT_RULES.forEach((rule, index) => {
      expect(rule.rank).toBe(index + 1)
      expect(rule.points).toBeGreaterThan(0)
      if (index > 0) expect(rule.points).toBeLessThan(MONTHLY_POINT_RULES[index - 1].points)
    })
    expect(POINT_BANDS.length).toBeGreaterThan(0)
    POINT_BANDS.forEach((band, index) => {
      expect(band.points).toBeGreaterThan(0)
      if (index > 0) expect(band.points).toBeLessThan(POINT_BANDS[index - 1].points)
    })
  })

  it("商品 id 唯一、积分为正且有图片", () => {
    expect(new Set(STORE_REWARDS.map((reward) => reward.id)).size).toBe(STORE_REWARDS.length)
    for (const reward of STORE_REWARDS) {
      expect(reward.cost).toBeGreaterThan(0)
      expect(reward.image).not.toBe("")
    }
  })
})
