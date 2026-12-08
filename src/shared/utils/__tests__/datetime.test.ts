import { describe, expect, it } from "vitest"
import {
  formatContestRelativeTime,
  formatCount,
  formatHourMinute,
  formatMonthDay,
  formatMonthDayTime,
  formatRateOneDecimal,
} from "../datetime"

/** 构造上海时间对应的秒级时间戳：Date.UTC 的小时 - 8 = 上海小时 */
const shanghaiSeconds = (year: number, month: number, day: number, hour = 0, minute = 0): number =>
  Date.UTC(year, month - 1, day, hour - 8, minute) / 1000

describe("formatMonthDayTime / formatMonthDay / formatHourMinute", () => {
  const ts = shanghaiSeconds(2026, 12, 3, 12, 5)

  it("按 Asia/Shanghai 输出 MM-DD HH:mm / MM-DD / HH:mm", () => {
    expect(formatMonthDayTime(ts)).toBe("12-03 12:05")
    expect(formatMonthDay(ts)).toBe("12-03")
    expect(formatHourMinute(ts)).toBe("12:05")
  })

  it("0 / 非法值回退", () => {
    expect(formatMonthDayTime(0)).toBe("—")
    expect(formatMonthDayTime("abc")).toBe("—")
    expect(formatMonthDay("")).toBe("—")
    expect(formatHourMinute(undefined)).toBe("—")
    expect(formatMonthDayTime(0, "未同步")).toBe("未同步")
  })
})

describe("formatContestRelativeTime", () => {
  // 现在 = 上海 2026-12-04 12:00
  const now = new Date(Date.UTC(2026, 11, 4, 4, 0))

  it("当天 / 明天 / 后天 / 3 天后", () => {
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 4, 19, 0), now)).toBe("今天 19:00")
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 5, 22, 35), now)).toBe("明天 22:35")
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 6, 14, 0), now)).toBe("后天 14:00")
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 7, 9, 0), now)).toBe("3 天后 09:00")
  })

  it("3~14 天用「N 天后」，超过 14 天与已结束回退到 MM-DD HH:mm", () => {
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 13, 14, 0), now)).toBe(
      "9 天后 14:00",
    )
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 18, 9, 30), now)).toBe(
      "14 天后 09:30",
    )
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 19, 9, 30), now)).toBe("12-19 09:30")
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 9, 12, 20, 0), now)).toBe("09-12 20:00")
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 4, 8, 0), now)).toBe("12-04 08:00")
  })

  it("无时间戳返回时间待定", () => {
    expect(formatContestRelativeTime(0, now)).toBe("时间待定")
    expect(formatContestRelativeTime(undefined, now)).toBe("时间待定")
  })
})

describe("formatRateOneDecimal", () => {
  it("按 demo 保留一位小数，分母 0 显示破折号", () => {
    expect(formatRateOneDecimal(4, 6)).toBe("66.7%")
    expect(formatRateOneDecimal(0, 0)).toBe("—")
    expect(formatRateOneDecimal(1, 3)).toBe("33.3%")
    expect(formatRateOneDecimal(Number.NaN, 3)).toBe("—")
  })
})

describe("formatCount", () => {
  it("千分位展示，非法与负数回退 0", () => {
    expect(formatCount(1234)).toBe("1,234")
    expect(formatCount(0)).toBe("0")
    expect(formatCount(-5)).toBe("0")
    expect(formatCount(undefined)).toBe("0")
  })
})
