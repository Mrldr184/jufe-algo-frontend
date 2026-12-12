/**
 * 插件自动同步选项（08 §2.9-6 / 附录 J）：0=关闭，可选 6..12 小时，旧存值 1..5 钳到 6。
 *
 * 独立用例：只读 packages/userscript 的公开导出，不连后端、不依赖 UI。
 */
import { describe, expect, it } from "vitest"
import {
  AUTO_SYNC_HOUR_OPTIONS,
  DEFAULT_AUTO_SYNC_HOURS,
  HOUR_MS,
  MAX_AUTO_SYNC_HOURS,
  MIN_AUTO_SYNC_HOURS,
  normalizeAutoSyncHours,
  shouldAutoSync,
} from "../../../packages/userscript/src/sync"

describe("自动同步间隔的可选集合", () => {
  it("下拉只有 0 与 6..12：不含 1..5，也不含 13+", () => {
    expect([...AUTO_SYNC_HOUR_OPTIONS]).toEqual([0, 6, 7, 8, 9, 10, 11, 12])
    expect(new Set(AUTO_SYNC_HOUR_OPTIONS).size).toBe(AUTO_SYNC_HOUR_OPTIONS.length)
    expect(MIN_AUTO_SYNC_HOURS).toBe(6)
    expect(MAX_AUTO_SYNC_HOURS).toBe(12)
    expect(DEFAULT_AUTO_SYNC_HOURS).toBe(6)
  })

  it("0 保持「关闭」，不会被下限钳成 6", () => {
    expect(normalizeAutoSyncHours(0)).toBe(0)
  })

  it("6..12 原值保留（含边界）", () => {
    for (let hours = MIN_AUTO_SYNC_HOURS; hours <= MAX_AUTO_SYNC_HOURS; hours += 1) {
      expect(normalizeAutoSyncHours(hours)).toBe(hours)
    }
  })

  it("旧存值 1..5 一律钳到下限 6", () => {
    for (let hours = 1; hours < MIN_AUTO_SYNC_HOURS; hours += 1) {
      expect(normalizeAutoSyncHours(hours)).toBe(MIN_AUTO_SYNC_HOURS)
    }
  })

  it("越界、负数、小数与非数字回落默认 6（不猜用户意图）", () => {
    const rejected: unknown[] = [
      -1,
      -6,
      MAX_AUTO_SYNC_HOURS + 1,
      24,
      6.5,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "8",
      null,
      undefined,
      true,
      {},
    ]
    for (const value of rejected) {
      expect(normalizeAutoSyncHours(value)).toBe(DEFAULT_AUTO_SYNC_HOURS)
    }
  })
})

describe("自动同步到期判定", () => {
  const now = Date.UTC(2026, 11, 13, 0, 0, 0)

  it("关闭（0 小时）时永不同步，即使很久没成功", () => {
    expect(shouldAutoSync({ hours: 0, lastSuccessfulSyncAt: 0, now })).toBe(false)
    expect(shouldAutoSync({ hours: 0, now })).toBe(false)
  })

  it("从未成功同步过：立即允许同步", () => {
    expect(shouldAutoSync({ hours: 6, now })).toBe(true)
  })

  it("未到间隔不触发；达到或超过间隔触发", () => {
    const last = now - 6 * HOUR_MS
    expect(shouldAutoSync({ hours: 6, lastSuccessfulSyncAt: last + 1, now })).toBe(false)
    expect(shouldAutoSync({ hours: 6, lastSuccessfulSyncAt: last, now })).toBe(true)
    expect(shouldAutoSync({ hours: 6, lastSuccessfulSyncAt: last - 1, now })).toBe(true)
  })

  it("按小时换算（12 小时边界同样成立）", () => {
    expect(shouldAutoSync({ hours: 12, lastSuccessfulSyncAt: now - 12 * HOUR_MS + 1, now })).toBe(
      false,
    )
    expect(shouldAutoSync({ hours: 12, lastSuccessfulSyncAt: now - 12 * HOUR_MS, now })).toBe(true)
    expect(HOUR_MS).toBe(60 * 60 * 1000)
  })
})
