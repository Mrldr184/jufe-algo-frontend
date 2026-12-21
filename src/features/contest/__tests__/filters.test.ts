import { describe, expect, it } from "vitest"
import {
  contestCustomRangeError,
  contestTimePresetRange,
  isValidContestDate,
  shanghaiContestDateRange,
} from "../filters"
import { contestAcText, contestRankText, contestTotalCountText } from "../constants"

describe("比赛筛选时间口径", () => {
  it("预设区间以给定时刻为终点：近7天 / 近一年 / 不限时间", () => {
    const now = new Date("2026-12-19T10:00:00Z")
    expect(contestTimePresetRange("all", now)).toEqual({})
    expect(contestTimePresetRange("7d", now)).toEqual({
      from: "2026-12-12T10:00:00.000Z",
      to: "2026-12-19T10:00:00.000Z",
    })
    expect(contestTimePresetRange("1y", now)).toEqual({
      from: "2025-12-19T10:00:00.000Z",
      to: "2026-12-19T10:00:00.000Z",
    })
  })

  it("自定义日期按上海自然日闭区间转 RFC3339，并拒绝缺日期、非法日期与倒置区间", () => {
    expect(isValidContestDate("2026-02-28")).toBe(true)
    expect(isValidContestDate("2026-02-30")).toBe(false)
    expect(isValidContestDate("2026-2-3")).toBe(false)
    expect(contestCustomRangeError("", "")).toBe("")
    expect(contestCustomRangeError("2026-12-01", "")).toBe("请选择开始和结束日期")
    expect(contestCustomRangeError("2026-12-10", "2026-12-01")).toBe("开始日期不能晚于结束日期")
    expect(shanghaiContestDateRange("2026-12-10", "2026-12-01")).toBeNull()
    expect(shanghaiContestDateRange("2026-12-01", "2026-12-10")).toEqual({
      from: "2026-11-30T16:00:00.000Z",
      to: "2026-12-10T15:59:59.000Z",
    })
  })

  it("题数未知不展示；名次与 AC 的 null 显示「—」而不是 0", () => {
    expect(contestTotalCountText(6)).toBe("共 6 题")
    expect(contestTotalCountText(null)).toBe("")
    expect(contestTotalCountText(undefined)).toBe("")
    expect(contestRankText(null)).toBe("—")
    expect(contestRankText(0)).toBe("第 0 名")
    expect(contestRankText(12)).toBe("第 12 名")
    expect(contestAcText(null)).toBe("—")
    expect(contestAcText(0)).toBe("0 题")
  })
})
