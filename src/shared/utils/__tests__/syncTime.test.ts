import { describe, expect, it } from "vitest"
import { formatSyncTimestamp } from "../syncTime"

describe("formatSyncTimestamp（BUG-03 未同步时间显示 1970）", () => {
  it("0、'0'、空值、负数、NaN 一律回退「未同步」", () => {
    for (const value of [0, "0", null, undefined, NaN, -1, ""]) {
      expect(formatSyncTimestamp(value)).toBe("未同步")
    }
  })

  it("数字与 protojson 字符串时间戳都能正常格式化，且不再出现 1970", () => {
    const seconds = Math.floor(new Date("2026-12-03T20:01:06+08:00").getTime() / 1000)
    for (const value of [seconds, String(seconds)]) {
      const text = formatSyncTimestamp(value)
      expect(text).toMatch(/\d{2}\/\d{2} \d{2}:\d{2}/)
      expect(text).not.toContain("1970")
    }
  })

  it("支持自定义回退文案", () => {
    expect(formatSyncTimestamp("0", "未知时间")).toBe("未知时间")
    expect(formatSyncTimestamp(undefined, "未知时间")).toBe("未知时间")
  })
})
