/**
 * RFC3339 ↔ datetime-local（Asia/Shanghai），不依赖浏览器时区。
 */
import { describe, expect, it } from "vitest"
import { formatTaskDateTime, fromDateTimeLocal, toDateTimeLocal, windowSpanMs } from "../datetime"

describe("任务时间工具（W4-10）", () => {
  it("上海本地输入转 RFC3339 UTC", () => {
    expect(fromDateTimeLocal("2026-12-09T08:00")).toBe("2026-12-09T00:00:00.000Z")
    expect(fromDateTimeLocal("2026-12-09T23:59")).toBe("2026-12-09T15:59:00.000Z")
    expect(fromDateTimeLocal("bad")).toBeNull()
  })

  it("RFC3339 转上海本地输入与展示", () => {
    expect(toDateTimeLocal("2026-12-09T00:00:00Z")).toBe("2026-12-09T08:00")
    expect(formatTaskDateTime("2026-12-09T00:00:00Z")).toBe("2026-12-09 08:00")
    expect(formatTaskDateTime(null)).toBe("—")
  })

  it("时间窗跨度（毫秒）", () => {
    expect(windowSpanMs("2026-12-01T00:00", "2026-12-02T00:00")).toBe(86400000)
    expect(windowSpanMs("bad", "2026-12-02T00:00")).toBeNull()
  })
})
