import { describe, expect, it } from "vitest"
import {
  formatAverage,
  formatStatValue,
  percentOf,
  percentageOrNaN,
  progressPercent,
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

describe("percentageOrNaN（BIZ-07 除零显示）", () => {
  it("正常百分比", () => {
    expect(percentageOrNaN(1, 4)).toBe(25)
    expect(percentageOrNaN(0, 4)).toBe(0)
  })

  it('分母为 0/非法返回 NaN，展示层转 "—"', () => {
    expect(Number.isNaN(percentageOrNaN(5, 0))).toBe(true)
    expect(Number.isNaN(percentageOrNaN(0, 0))).toBe(true)
    expect(Number.isNaN(percentageOrNaN(Number.NaN, 3))).toBe(true)
    expect(formatStatValue(percentageOrNaN(5, 0))).toBe("—")
  })
})

describe("progressPercent（进度条除零兜底）", () => {
  it("正常进度并 clamp 到 0~100", () => {
    expect(progressPercent(1, 4)).toBe(25)
    expect(progressPercent(0, 4)).toBe(8)
    expect(progressPercent(10, 4)).toBe(100)
  })

  it("分母为 0/非法时回退到最小可见值，不产生 NaN", () => {
    expect(progressPercent(3, 0)).toBe(8)
    expect(progressPercent(Number.NaN, Number.NaN)).toBe(8)
    expect(Number.isNaN(progressPercent(1, 0))).toBe(false)
  })
})
