/**
 * 内容域展示口径（时间一律 Asia/Shanghai）。
 */
import { describe, expect, it } from "vitest"
import { formatDateTime, formatShortDateTime } from "../format"

describe("内容域时间格式（Asia/Shanghai）", () => {
  it("UTC / 带偏移的 ISO 都换算成北京时间", () => {
    expect(formatDateTime("2026-12-08T02:00:00Z")).toBe("2026-12-08 10:00")
    expect(formatDateTime("2026-12-08T16:30:00+08:00")).toBe("2026-12-08 16:30")
    expect(formatShortDateTime("2026-12-08T02:00:00Z")).toBe("12-08 10:00")
  })

  it("缺失 / 非法时间显示「—」，不渲染 0 或空串", () => {
    expect(formatDateTime(null)).toBe("—")
    expect(formatDateTime("")).toBe("—")
    expect(formatDateTime("not-a-date")).toBe("—")
    expect(formatShortDateTime(undefined)).toBe("—")
  })
})
