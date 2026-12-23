import { describe, expect, it } from "vitest"
import {
  PLATFORM_ORDER_UPPER,
  getOjPlatform,
  platformColorVarOf,
  platformLabelOf,
} from "@/shared/utils/platform"

describe("platformLabelOf（只认规范 UPPER_SNAKE 键）", () => {
  it("maps the six canonical keys to their existing display names", () => {
    expect(platformLabelOf("CODEFORCES")).toBe("CodeForces")
    expect(platformLabelOf("ATCODER")).toBe("AtCoder")
    expect(platformLabelOf("NOWCODER")).toBe("牛客")
    expect(platformLabelOf("LUOGU")).toBe("洛谷")
    expect(platformLabelOf("QOJ")).toBe("QOJ")
    expect(platformLabelOf("LEETCODE")).toBe("力扣")
  })

  it("trims keys, returns unknown keys as-is and returns empty for blank", () => {
    expect(platformLabelOf("  LEETCODE  ")).toBe("力扣")
    expect(platformLabelOf("HDU")).toBe("HDU")
    // 旧 TitleCase 键不再是可识别键，不会悄悄回退到另一套映射
    expect(platformLabelOf("LeetCode")).toBe("LeetCode")
    expect(platformLabelOf("")).toBe("")
    expect(platformLabelOf(null)).toBe("")
    expect(platformLabelOf(undefined)).toBe("")
  })

  it("covers all six platforms in the canonical order with brand color variables", () => {
    expect(PLATFORM_ORDER_UPPER).toEqual([
      "CODEFORCES",
      "ATCODER",
      "NOWCODER",
      "LUOGU",
      "QOJ",
      "LEETCODE",
    ])
    expect(getOjPlatform("LEETCODE")?.colorVar).toBe("var(--oj-leetcode)")
    expect(platformColorVarOf("LEETCODE")).toBe("var(--oj-leetcode)")
    expect(platformColorVarOf("HDU")).toBe("var(--ink-3)")
  })
})
