import { describe, expect, it } from "vitest"
import {
  formatAverage,
  formatStatValue,
  percentOf,
  safeAverage,
  safePercentage,
} from "../profileStats"

describe("safeAverage", () => {
  it("正常求平均", () => {
    expect(safeAverage(10, 4)).toBe(2.5)
  })

  it("除零/非法输入返回 0（不产生 NaN/Infinity）", () => {
    expect(safeAverage(10, 0)).toBe(0)
    expect(safeAverage(10, -1)).toBe(0)
    expect(safeAverage(Number.NaN, 3)).toBe(0)
    expect(safeAverage(10, Number.NaN)).toBe(0)
    expect(safeAverage(Number.POSITIVE_INFINITY, 3)).toBe(0)
  })
})

describe("safePercentage 与 percentOf", () => {
  it("正常百分比", () => {
    expect(safePercentage(1, 4)).toBe(25)
    expect(percentOf(1, 4)).toBe(25)
  })

  it("分子/分母为 0 或非法时返回 0", () => {
    expect(safePercentage(0, 0)).toBe(0)
    expect(safePercentage(5, 0)).toBe(0)
    expect(percentOf(0, 0)).toBe(0)
    expect(percentOf(Number.NaN, 3)).toBe(0)
    expect(percentOf(3, Number.NaN)).toBe(0)
  })
})

describe("formatStatValue", () => {
  it("整数原样、小数两位", () => {
    expect(formatStatValue(12)).toBe("12")
    expect(formatStatValue(12.345)).toBe("12.35")
    expect(formatStatValue(0)).toBe("0")
  })

  it("非有限数显示占位符", () => {
    expect(formatStatValue(Number.NaN)).toBe("—")
    expect(formatStatValue(Number.POSITIVE_INFINITY)).toBe("—")
  })
})

describe("formatAverage", () => {
  it("有效值保留两位", () => {
    expect(formatAverage(2.5)).toBe("2.50")
    expect(formatAverage(0)).toBe("0.00")
  })

  it("除零结果（Infinity/NaN）显示占位符", () => {
    expect(formatAverage(Number.POSITIVE_INFINITY)).toBe("—")
    expect(formatAverage(Number.NaN)).toBe("—")
  })
})
