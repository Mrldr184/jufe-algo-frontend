import { describe, expect, it } from "vitest"
import {
  buildShanghaiDateRange,
  formatShanghaiDate,
  formatShanghaiDateKey,
  MAX_HEATMAP_DAYS,
  formatShanghaiMonthKey,
  getShanghaiHour,
  getShanghaiMinute,
  shanghaiDateParts,
  shanghaiWeekStartSeconds,
} from "../date"

const seconds = (iso: string): number => Math.floor(new Date(iso).getTime() / 1000)

describe("Asia/Shanghai 日期口径（BIZ-08）", () => {
  it("UTC 前一天晚上属于上海次日", () => {
    const time = seconds("2025-12-31T16:30:00Z") // 2026-01-01 00:30 +08
    expect(formatShanghaiDateKey(time)).toBe("2026-01-01")
    expect(formatShanghaiMonthKey(time)).toBe("2026-01")
    expect(getShanghaiHour(time)).toBe(0)
    expect(getShanghaiMinute(time)).toBe(30)
  })

  it("上海当日 23:59 仍属于当日", () => {
    const time = seconds("2025-12-31T15:59:00Z") // 2025-12-31 23:59 +08
    expect(formatShanghaiDateKey(time)).toBe("2025-12-31")
    expect(getShanghaiHour(time)).toBe(23)
    expect(shanghaiDateParts(new Date("2025-12-31T15:59:00Z")).weekday).toBe(3)
  })
})

describe("自然周口径（BIZ-04，周一 00:00 Asia/Shanghai）", () => {
  const expectedWeekStart = Math.floor(new Date("2026-11-29T16:00:00Z").getTime() / 1000)

  it("周中时间归到本周一 00:00", () => {
    const wednesday = new Date("2026-12-02T04:00:00Z") // 2026-12-02 12:00 +08 周三
    expect(shanghaiWeekStartSeconds(wednesday)).toBe(expectedWeekStart)
  })

  it("周日仍归属上一周", () => {
    const sunday = new Date("2026-12-06T04:00:00Z") // 2026-12-06 12:00 +08 周日
    expect(shanghaiWeekStartSeconds(sunday)).toBe(expectedWeekStart)
  })

  it("周一 00:00 边界进入新一周", () => {
    const monday = new Date("2026-11-29T16:00:00Z")
    expect(shanghaiWeekStartSeconds(monday)).toBe(expectedWeekStart)
    const oneMinuteBefore = new Date("2026-11-29T15:59:00Z")
    expect(shanghaiWeekStartSeconds(oneMinuteBefore)).toBe(expectedWeekStart - 7 * 86400)
  })
})

describe("热力图请求区间（修复 Heatmap 400 回归）", () => {
  const now = new Date("2026-12-02T04:00:00Z") // 2026-12-02 12:00 +08

  it("输出 YYYY-MM-DD 且默认收敛到 400 天（含首尾）", () => {
    const range = buildShanghaiDateRange(now)
    expect(range).toEqual({ startDate: "2025-10-29", endDate: "2026-12-02" })
    const span =
      (Date.parse(`${range.endDate}T00:00:00Z`) - Date.parse(`${range.startDate}T00:00:00Z`)) /
        86400000 +
      1
    expect(span).toBe(MAX_HEATMAP_DAYS)
  })

  it("超过 400 天按 400 收敛，非正/非法按 1 天处理", () => {
    expect(buildShanghaiDateRange(now, 999)).toEqual(buildShanghaiDateRange(now, 400))
    expect(buildShanghaiDateRange(now, 0)).toEqual({
      startDate: "2026-12-02",
      endDate: "2026-12-02",
    })
    expect(buildShanghaiDateRange(now, Number.NaN)).toEqual(buildShanghaiDateRange(now, 400))
  })

  it("formatShanghaiDate 跨 UTC 日边界仍是上海当日", () => {
    expect(formatShanghaiDate(new Date("2025-12-31T16:30:00Z"))).toBe("2026-01-01")
    expect(formatShanghaiDate(new Date("2025-12-31T15:59:00Z"))).toBe("2025-12-31")
  })
})
