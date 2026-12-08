import { describe, expect, it } from "vitest"
import { getPlatformLabel, PLATFORM_LABELS } from "@/shared/utils/platform"

describe("getPlatformLabel", () => {
  it("maps LeetCode to Chinese 力扣 (F4/F5)", () => {
    expect(getPlatformLabel("LeetCode")).toBe("力扣")
  })

  it("maps the other five OJs to their existing display names", () => {
    expect(getPlatformLabel("AtCoder")).toBe("AtCoder")
    expect(getPlatformLabel("NowCoder")).toBe("牛客")
    expect(getPlatformLabel("LuoGu")).toBe("洛谷")
    expect(getPlatformLabel("CodeForces")).toBe("CodeForces")
    expect(getPlatformLabel("QOJ")).toBe("QOJ")
  })

  it("trims keys, falls back to raw unknown keys and returns empty for blank", () => {
    expect(getPlatformLabel("  LeetCode  ")).toBe("力扣")
    expect(getPlatformLabel("HDU")).toBe("HDU")
    expect(getPlatformLabel("")).toBe("")
    expect(getPlatformLabel(null)).toBe("")
    expect(getPlatformLabel(undefined)).toBe("")
  })

  it("covers all six supported platforms", () => {
    expect(Object.keys(PLATFORM_LABELS)).toHaveLength(6)
  })
})
