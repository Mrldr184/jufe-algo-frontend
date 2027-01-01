/**
 * 力扣只在「流水 / 热力图」处缺席：平台三数与生涯三数都齐全。
 *
 * 契约：六平台都有三数；未绑定平台三数为 null（不是 0）→ 「—」；
 * 力扣没有提交流水/每日明细，因此时间窗与热力图 AC 才需要说明。
 */
import { describe, expect, it } from "vitest"
import {
  AGGREGATE_ONLY_TEXT,
  UNAVAILABLE_TEXT,
  availabilityNote,
  excludedPlatformLabels,
  heatmapAcUnavailable,
  nullableCountText,
} from "../availability"
import { PLATFORM_STATS, USER_STATISTICS, HEATMAP } from "@/test/msw/handlers"

const byPlatform = (platform: string) =>
  PLATFORM_STATS.items.find((item) => item.platform === platform)!

describe("力扣三数正常、缺席只在流水/热力图", () => {
  it("力扣行三数来自平台快照：正常显示数字，且保序 solved ≤ ac_submits ≤ submits", () => {
    const leetcode = byPlatform("LEETCODE")
    expect(leetcode.bound).toBe(true)
    expect(nullableCountText(leetcode.solved)).toBe("120")
    expect(nullableCountText(leetcode.ac_submits)).toBe("140")
    expect(nullableCountText(leetcode.submits)).toBe("160")
    expect(leetcode.solved!).toBeLessThanOrEqual(leetcode.ac_submits!)
    expect(leetcode.ac_submits!).toBeLessThanOrEqual(leetcode.submits!)
  })

  it("凡 null 一律「—」，绝不出现 0", () => {
    expect(nullableCountText(null)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(undefined)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(null)).not.toBe("0")
    // 真实的 0 仍然显示 0（区分「没有做题」与「不提供数据」）
    expect(nullableCountText(0)).toBe("0")
  })

  it("未绑定平台三数为 null → 「—」，不用 0 冒充", () => {
    const luogu = byPlatform("LUOGU")
    expect(luogu.bound).toBe(false)
    expect(nullableCountText(luogu.solved)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(luogu.ac_submits)).toBe(UNAVAILABLE_TEXT)
    expect(nullableCountText(luogu.submits)).toBe(UNAVAILABLE_TEXT)
  })

  it("CF 行有流水时正常显示数字", () => {
    const cf = byPlatform("CODEFORCES")
    expect(nullableCountText(cf.solved)).toBe("300")
    expect(nullableCountText(cf.ac_submits)).toBe("400")
    expect(nullableCountText(cf.submits)).toBe("900")
  })

  it("统计汇总：排除平台按 labelOf 映射并进入说明，无排除平台时不硬塞提示", () => {
    const labelOf = (key: string) => "label:" + key.toLowerCase()
    const availability = USER_STATISTICS.availability
    expect(excludedPlatformLabels(availability, labelOf)).toEqual(["label:leetcode"])

    const note = availabilityNote(availability, labelOf)
    expect(note).toContain("label:leetcode")
    expect(note).not.toContain("LEETCODE")
    expect(note.trim().length).toBeGreaterThan("label:leetcode".length)

    const multi = { ...availability, excluded_platforms: ["LEETCODE", "LUOGU"] }
    expect(excludedPlatformLabels(multi, labelOf)).toEqual(["label:leetcode", "label:luogu"])
    const multiNote = availabilityNote(multi, labelOf)
    expect(multiNote).toContain("label:leetcode")
    expect(multiNote).toContain("label:luogu")
    expect(multiNote).not.toBe(note)

    // 没有排除平台时不硬塞提示
    expect(availabilityNote({ ...availability, excluded_platforms: [] }, labelOf)).toBe("")
    expect(availabilityNote(null, labelOf)).toBe("")
  })

  it("热力图：ac_detail_available=false 时标记「仅汇总」；日 ac=null 不当 0", () => {
    expect(heatmapAcUnavailable(HEATMAP.availability)).toBe(true)
    expect(HEATMAP.totals.ac).toBeNull()
    expect(HEATMAP.days.every((day) => day.ac === null)).toBe(true)
    expect(heatmapAcUnavailable({ ...HEATMAP.availability, ac_detail_available: true })).toBe(false)
    expect(AGGREGATE_ONLY_TEXT).toBe("仅汇总")
  })
})
