import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { CoreSubmitLogGetByIdData } from "../api"
import { buildWeeklyReport } from "../v11Features"

// 2026-12-03 12:00 +08（周四）；本周一 00:00 +08 = 2026-11-29T16:00:00Z
const NOW = new Date("2026-12-03T04:00:00Z")

const submit = (status: string, time: number, problem = "A"): CoreSubmitLogGetByIdData => ({
  id: time,
  userId: 1,
  platform: "AtCoder" as any,
  contest: "",
  problem,
  submitId: `AtCoder-${problem}-${time}`,
  lang: "C++",
  status,
  time: String(Math.floor(time / 1000)),
})

describe("buildWeeklyReport 自然周与上海日期口径（BIZ-04/08）", () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("使用周一 00:00 自然周，而不是滚动 7 天", () => {
    // 上周五 12:00 +08（距今 6 天，但属于上一个自然周）
    const lastFriday = new Date("2026-11-27T04:00:00Z").getTime()
    const report = buildWeeklyReport(null, [submit("AC", lastFriday, "P1")], [])
    expect(report.summary).toContain("本周训练记录还不够多")
    expect(report.metrics[0].value).toBe("0")
  })

  it("周一 00:30 的提交计入本周，周日 23:59 的提交不计入", () => {
    const mondayEarly = new Date("2026-11-29T16:30:00Z").getTime() // 周一 00:30 +08
    const sundayLate = new Date("2026-11-29T15:59:00Z").getTime() // 周日 23:59 +08
    const report = buildWeeklyReport(
      null,
      [submit("AC", mondayEarly, "P1"), submit("WA", sundayLate, "P2")],
      [],
    )
    expect(report.summary).toContain("本周 AC 1 题")
    expect(report.summary).toContain("提交 1 次")
  })

  it("活跃天数按 Asia/Shanghai 自然日统计（UTC 同一天、上海跨两天）", () => {
    const mondayNight = new Date("2026-11-30T15:00:00Z").getTime() // 周一 23:00 +08
    const tuesdayEarly = new Date("2026-11-30T17:00:00Z").getTime() // 周二 01:00 +08
    // 旧实现用 UTC 日期会把两条记录算成同一天
    expect(new Date(mondayNight).toISOString().slice(0, 10)).toBe(
      new Date(tuesdayEarly).toISOString().slice(0, 10),
    )
    const report = buildWeeklyReport(
      null,
      [submit("WA", mondayNight, "P1"), submit("WA", tuesdayEarly, "P2")],
      [],
    )
    expect(report.summary).toContain("活跃 2 天")
    expect(report.metrics[2].hint).toContain("本周")
  })
})
