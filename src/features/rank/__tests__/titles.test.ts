/**
 * 成长称号纯逻辑单测：等级边界与配置完整性。
 */
import { describe, expect, it } from "vitest"
import { GROWTH_TITLES, growthTitleForScore } from "../titles"

describe("GROWTH_TITLES 配置", () => {
  it("共 8 级，level 与门槛递增，key 唯一", () => {
    expect(GROWTH_TITLES).toHaveLength(8)
    expect(new Set(GROWTH_TITLES.map((title) => title.key)).size).toBe(8)
    GROWTH_TITLES.forEach((title, index) => {
      expect(title.level).toBe(index + 1)
      if (index > 0) expect(title.threshold).toBeGreaterThan(GROWTH_TITLES[index - 1].threshold)
    })
  })
})

describe("growthTitleForScore 边界", () => {
  it.each([
    [0, 1],
    [100, 1],
    [101, 2],
    [300, 2],
    [301, 3],
    [600, 3],
    [601, 4],
    [900, 4],
    [901, 5],
    [1200, 5],
    [1201, 6],
    [1600, 6],
    [1601, 7],
    [2000, 7],
    [2001, 8],
    [99999, 8],
  ])("刷题数 %d → L%d", (score, level) => {
    expect(growthTitleForScore(score).level).toBe(level)
  })

  it("非法分数按 0 处理（L1）", () => {
    expect(growthTitleForScore(Number.NaN).level).toBe(1)
    expect(growthTitleForScore(Number.POSITIVE_INFINITY).level).toBe(1)
  })
})
