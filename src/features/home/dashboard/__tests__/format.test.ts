/** 对比文案边界：0 基准 / null / 非有限数 / 负零，不出现 NaN、Infinity、-0.0%。 */
import { describe, expect, it } from "vitest"
import { comparisonViewOf } from "../format"

const comparison = (
  previous: number | null,
  delta: number | null,
  percent: number | null,
  direction: "UP" | "DOWN" | "FLAT" | null,
) => ({
  acSubmits: 10,
  previousAcSubmits: previous,
  delta,
  deltaPercent: percent,
  direction,
})

describe("comparisonViewOf", () => {
  it("上期为 0 / percent=null：显示「—」并注明较上期 0 次", () => {
    const view = comparisonViewOf(comparison(0, 5, null, "UP"))
    expect(view.percentText).toBe("—")
    expect(view.caption).toBe("较上期 0 次")
    expect(view.detail).toContain("0 次")
    expect(view.percentText).not.toMatch(/NaN|Infinity/)
  })

  it("正负百分比带方向符号，零与负零不出现 -0.0%", () => {
    expect(comparisonViewOf(comparison(200, 36, 18, "UP"))).toMatchObject({
      arrow: "↑",
      percentText: "+18.0%",
      caption: "较上期",
      tone: "ok",
    })
    expect(comparisonViewOf(comparison(90, -10, -11.1, "DOWN"))).toMatchObject({
      arrow: "↓",
      percentText: "-11.1%",
      tone: "bad",
    })
    expect(comparisonViewOf(comparison(10, 0, -0.04, "FLAT")).percentText).toBe("0.0%")
    expect(comparisonViewOf(comparison(10, 0, 0, "FLAT"))).toMatchObject({
      arrow: "→",
      percentText: "0.0%",
      tone: "neutral",
    })
  })

  it("对比缺失或非有限数不抛错、不显示 NaN / Infinity", () => {
    const missing = comparisonViewOf(null)
    expect(missing.percentText).toBe("—")
    expect(missing.caption).toBe("较上期")
    expect(missing.direction).toBe("NONE")
    const broken = comparisonViewOf(comparison(10, 1, Number.NaN, null))
    expect(broken.percentText).toBe("—")
    expect(broken.direction).toBe("NONE")
    expect(broken.percentText).not.toMatch(/NaN|Infinity/)
  })
})
