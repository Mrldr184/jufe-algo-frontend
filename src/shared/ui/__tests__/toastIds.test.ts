import { describe, expect, it } from "vitest"
import { resolveToastId } from "../toastIds"

describe("resolveToastId", () => {
  it("优先使用事件 detail 中携带的单调 id", () => {
    expect(resolveToastId(1)).toBe(1)
    expect(resolveToastId(42)).toBe(42)
    expect(resolveToastId("7")).toBe(7)
  })

  it("缺失/非法 id 回退到时间戳（兼容旧事件，不产生 NaN key）", () => {
    const now = 1700000000000
    expect(resolveToastId(undefined, now)).toBe(now)
    expect(resolveToastId(null, now)).toBe(now)
    expect(resolveToastId(0, now)).toBe(now)
    expect(resolveToastId(-1, now)).toBe(now)
    expect(resolveToastId(Number.NaN, now)).toBe(now)
    expect(resolveToastId("abc", now)).toBe(now)
  })
})
