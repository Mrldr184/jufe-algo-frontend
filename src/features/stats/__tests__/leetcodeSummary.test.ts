/**
 * 力扣汇总条的口径：未绑定 / 没有快照 → 整条不出现；没有基线 → 不显示 +K；
 * null 一律不当 0（「没有数据」与「真的 0」是两件事）。
 */
import { describe, expect, it } from "vitest"
import type { PlatformStatistics, PlatformStatisticsList } from "../api"
import { UNAVAILABLE_TEXT } from "../availability"
import { leetcodeSummaryOf } from "../leetcodeSummary"

const BASE: PlatformStatistics = {
  platform: "LEETCODE",
  bound: true,
  solved: 120,
  ac_submits: 140,
  submits: 160,
  submit_history_available: false,
  daily_ac_available: false,
  observed_at: "2026-12-08T02:00:00Z",
  previous_observed_at: null,
  previous_solved: null,
  delta_24h: null,
}

const listOf = (...items: PlatformStatistics[]): PlatformStatisticsList => ({ items })

describe("力扣汇总条的可见性", () => {
  it("没有平台数据 / 没有力扣行：整条不出现", () => {
    expect(leetcodeSummaryOf(null)).toBeNull()
    expect(leetcodeSummaryOf(listOf())).toBeNull()
    expect(
      leetcodeSummaryOf(
        listOf({ ...BASE, platform: "CODEFORCES", submit_history_available: true }),
      ),
    ).toBeNull()
  })

  it("未绑定：整条不出现（不把未绑定显示成 0）", () => {
    expect(leetcodeSummaryOf(listOf({ ...BASE, bound: false }))).toBeNull()
  })

  it("已绑定但没有快照：整条不出现（没有可展示的上次汇总时间）", () => {
    expect(leetcodeSummaryOf(listOf({ ...BASE, observed_at: null }))).toBeNull()
  })
})

describe("力扣汇总条的数值语义", () => {
  it("有快照、无基线：显示生涯 AC 与上次汇总时间，不显示 +K", () => {
    const summary = leetcodeSummaryOf(listOf(BASE))
    expect(summary).not.toBeNull()
    expect(summary!.solved).toBe(120)
    expect(summary!.solvedText).toBe("120")
    expect(summary!.delta).toBeNull()
    expect(summary!.deltaText).toBeNull()
    // 观测时间按 Asia/Shanghai 展示（02:00Z = 10:00）
    expect(summary!.observedAtText).toBe("2026-12-08 10:00")
  })

  it("有基线：+K 来自 delta_24h，K 可能为 0", () => {
    const baseline = {
      previous_observed_at: "2026-12-07T02:00:00Z",
      previous_solved: 114,
      delta_24h: 6,
    }
    const summary = leetcodeSummaryOf(listOf({ ...BASE, ...baseline }))
    expect(summary!.delta).toBe(6)
    expect(summary!.deltaText).toBe("+6")

    const unchanged = leetcodeSummaryOf(listOf({ ...BASE, ...baseline, delta_24h: 0 }))
    expect(unchanged!.delta).toBe(0)
    expect(unchanged!.deltaText).toBe("+0")
  })

  it("基线字段不完整时不臆造 +K（null 不当 0）", () => {
    // 没有 previous_observed_at：不是基线
    expect(
      leetcodeSummaryOf(listOf({ ...BASE, previous_solved: 114, delta_24h: 6 }))!.deltaText,
    ).toBeNull()
    // 有基线时间但缺 delta：同样不显示
    expect(
      leetcodeSummaryOf(listOf({ ...BASE, previous_observed_at: "2026-12-07T02:00:00Z" }))!
        .deltaText,
    ).toBeNull()
  })

  it("生涯 AC 为 null 时显示「—」而不是 0", () => {
    const summary = leetcodeSummaryOf(listOf({ ...BASE, solved: null }))
    expect(summary!.solved).toBeNull()
    expect(summary!.solvedText).toBe(UNAVAILABLE_TEXT)
    expect(summary!.solvedText).not.toBe("0")
  })
})
