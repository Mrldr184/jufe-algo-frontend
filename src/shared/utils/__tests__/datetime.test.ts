import { describe, expect, it } from "vitest"
import {
  formatContestRelativeTime,
  formatCount,
  formatHourMinute,
  formatMonthDay,
  formatMonthDayTime,
  formatRateOneDecimal,
  toShanghaiDate,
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

describe("toShanghaiDate 单一解析入口", () => {
  it("RFC3339 字符串：Z 与 +08:00 指向同一绝对时间", () => {
    const fromZ = toShanghaiDate("2026-12-09T10:00:00Z")
    const fromOffset = toShanghaiDate("2026-12-09T18:00:00+08:00")
    expect(fromZ).toBeInstanceOf(Date)
    expect(fromZ?.toISOString()).toBe("2026-12-09T10:00:00.000Z")
    expect(fromOffset?.toISOString()).toBe("2026-12-09T10:00:00.000Z")
    expect(fromZ?.getTime()).toBe(fromOffset?.getTime())
  })

  it("字符串会先 trim，空串一律 null", () => {
    expect(toShanghaiDate(" 2026-12-09T10:00:00Z ")?.toISOString()).toBe("2026-12-09T10:00:00.000Z")
    expect(toShanghaiDate("")).toBeNull()
    expect(toShanghaiDate("   ")).toBeNull()
    expect(toShanghaiDate("\t\n")).toBeNull()
  })

  it("纯数字串按秒级时间戳解析（兼容旧接口）", () => {
    const seconds = shanghaiSeconds(2026, 12, 3, 12, 5)
    expect(toShanghaiDate(String(seconds))?.getTime()).toBe(seconds * 1000)
    expect(toShanghaiDate(` ${seconds} `)?.getTime()).toBe(seconds * 1000)
    expect(toShanghaiDate("0")).toBeNull()
  })

  it("数字：秒级 > 0 有效，> 1e12 视为毫秒，0 / 负数 / NaN / Infinity 为 null", () => {
    const seconds = shanghaiSeconds(2026, 12, 3, 12, 5)
    expect(toShanghaiDate(seconds)?.getTime()).toBe(seconds * 1000)
    expect(toShanghaiDate(seconds * 1000)?.getTime()).toBe(seconds * 1000)
    expect(toShanghaiDate(0)).toBeNull()
    expect(toShanghaiDate(-1)).toBeNull()
    expect(toShanghaiDate(Number.NaN)).toBeNull()
    expect(toShanghaiDate(Number.POSITIVE_INFINITY)).toBeNull()
  })

  it("null / undefined / boolean / 对象 / 非法字符串一律 null", () => {
    expect(toShanghaiDate(null)).toBeNull()
    expect(toShanghaiDate(undefined)).toBeNull()
    expect(toShanghaiDate(true)).toBeNull()
    expect(toShanghaiDate(false)).toBeNull()
    expect(toShanghaiDate({})).toBeNull()
    expect(toShanghaiDate([])).toBeNull()
    expect(toShanghaiDate("abc")).toBeNull()
    expect(toShanghaiDate("2026-13-45T99:00:00Z")).toBeNull()
    expect(toShanghaiDate("2026-12-09T10:00:00")).not.toBeNull()
  })
})

describe("RFC3339 时间字段（新契约：last_submit_at / start_at / last_success_at 等）", () => {
  // 契约形状回归：2026-12-09T10:00:00Z = 上海 2026-12-09 18:00
  it("契约形状：2026-12-09T10:00:00Z → 12-09 18:00（上海 +8）", () => {
    expect(formatMonthDayTime("2026-12-09T10:00:00Z")).toBe("12-09 18:00")
    expect(formatMonthDay("2026-12-09T10:00:00Z")).toBe("12-09")
    expect(formatHourMinute("2026-12-09T10:00:00Z")).toBe("18:00")
  })

  it("带 +08:00 偏移的 RFC3339 与 Z 口径一致", () => {
    expect(formatMonthDayTime("2026-12-09T18:00:00+08:00")).toBe("12-09 18:00")
    expect(formatMonthDay("2026-12-09T18:00:00+08:00")).toBe("12-09")
    expect(formatHourMinute("2026-12-09T18:00:00+08:00")).toBe("18:00")
  })

  it("跨日：UTC 16:30 落到上海次日 00:30", () => {
    expect(formatMonthDayTime("2026-12-09T16:30:00Z")).toBe("12-10 00:30")
    expect(formatMonthDay("2026-12-09T16:30:00Z")).toBe("12-10")
    expect(formatHourMinute("2026-12-09T16:30:00Z")).toBe("00:30")
  })

  it("跨年：UTC 2026-12-31 17:00 落到上海 2027-01-01 01:00", () => {
    expect(formatMonthDayTime("2026-12-31T17:00:00Z")).toBe("01-01 01:00")
    expect(formatMonthDay("2026-12-31T17:00:00Z")).toBe("01-01")
    expect(formatHourMinute("2026-12-31T17:00:00Z")).toBe("01:00")
    // 上海本地 2026-12-31 23:30 仍是本年的最后一天
    expect(formatMonthDayTime("2026-12-31T23:30:00+08:00")).toBe("12-31 23:30")
  })

  it("数字秒级时间戳、纯数字串与毫秒时间戳输出一致（旧值兼容）", () => {
    const seconds = shanghaiSeconds(2026, 12, 9, 18, 0)
    const expected = "12-09 18:00"
    expect(formatMonthDayTime(seconds)).toBe(expected)
    expect(formatMonthDayTime(String(seconds))).toBe(expected)
    expect(formatMonthDayTime(seconds * 1000)).toBe(expected)
    // RFC3339 同一时刻的毫秒数（> 1e12）也走毫秒分支
    const millis = new Date("2026-12-09T10:00:00Z").getTime()
    expect(formatMonthDayTime(millis)).toBe(expected)
    expect(formatHourMinute(millis)).toBe("18:00")
    expect(formatMonthDay(millis)).toBe("12-09")
  })

  it("空串 / null / 非法字符串仍回退原 fallback（四函数）", () => {
    for (const bad of ["", "   ", null, undefined, true, Number.NaN, "not-a-date"]) {
      expect(formatMonthDayTime(bad)).toBe("—")
      expect(formatMonthDay(bad)).toBe("—")
      expect(formatHourMinute(bad)).toBe("—")
      expect(formatContestRelativeTime(bad)).toBe("时间待定")
    }
    expect(formatMonthDayTime("", "未同步")).toBe("未同步")
    expect(formatMonthDay(null, "--")).toBe("--")
    expect(formatHourMinute(undefined, "--")).toBe("--")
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

  it("RFC3339 字符串（start_at 新契约）与秒级时间戳结果一致", () => {
    expect(formatContestRelativeTime("2026-12-04T19:00:00+08:00", now)).toBe("今天 19:00")
    // UTC 22:35 = 上海次日 06:35
    expect(formatContestRelativeTime("2026-12-05T22:35:00Z", now)).toBe("后天 06:35")
    expect(formatContestRelativeTime("2026-12-05T22:35:00+08:00", now)).toBe("明天 22:35")
    expect(formatContestRelativeTime("2026-12-13T14:00:00+08:00", now)).toBe("9 天后 14:00")
    expect(formatContestRelativeTime("2026-12-19T09:30:00Z", now)).toBe("12-19 17:30")
    // 毫秒时间戳（> 1e12）与秒级时间戳等价
    expect(formatContestRelativeTime(shanghaiSeconds(2026, 12, 5, 22, 35) * 1000, now)).toBe(
      "明天 22:35",
    )
  })

  it("无时间戳返回时间待定", () => {
    expect(formatContestRelativeTime(0, now)).toBe("时间待定")
    expect(formatContestRelativeTime(undefined, now)).toBe("时间待定")
    expect(formatContestRelativeTime("", now)).toBe("时间待定")
    expect(formatContestRelativeTime(null, now)).toBe("时间待定")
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
