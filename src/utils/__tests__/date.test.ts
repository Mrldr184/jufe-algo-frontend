import { describe, expect, it } from "vitest"
import {
  formatShanghaiDateKey,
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
