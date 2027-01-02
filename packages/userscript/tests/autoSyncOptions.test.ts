/**
 * 插件自动同步（《数据从哪里来》）：间隔/旧存值兼容/节流/页面生命周期。
 *
 * 口径：服务端不存 OJ 密码，没有后台定时抓——自动同步只发生在洛谷/QOJ 页面开着
 * （或关闭前）的时候。所以这里覆盖四件事：
 *   1. 间隔：0=关闭、最短 30 分钟、旧「小时」存值可读；
 *   2. 触媒：可见期间每 30 分钟复查、隐藏/关闭前补一次、回到前台立刻补判；
 *   3. 客户端节流：30 分钟一次、每天 ≤24 次、正在同步不重入；
 *   4. 面板文案：说清「页面没开时不会同步」，不写「每 N 小时自动同步」。
 */
import { describe, expect, it } from "vitest"
import { createKeyValueStore } from "../src/gm"
import {
  AUTO_SYNC_DAILY_LIMIT,
  AUTO_SYNC_MINUTE_OPTIONS,
  AUTO_SYNC_TICK_MS,
  DEFAULT_AUTO_SYNC_MINUTES,
  MIN_AUTO_SYNC_MINUTES,
  MINUTE_MS,
  autoSyncIntervalLabel,
  autoSyncPausedNotice,
  createAutoSyncScheduler,
  decideAutoSync,
  legacyAutoSyncHoursToMinutes,
  normalizeAutoSyncMinutes,
  parseThrottleState,
  recordAutoSyncAttempt,
  resolveAutoSyncMinutes,
  shouldAutoSync,
  utcDayKey,
  type AutoSyncEventTarget,
  type AutoSyncThrottleState,
} from "../src/autosync"
import { autoSyncNoteText } from "../src/ui"

const DAY = "2026-12-14"
const noon = Date.parse(DAY + "T12:00:00.000Z")

/** 假定时器：只记录注册的回调与周期，测试自己 tick。 */
const createFakeTimers = () => {
  let nextId = 1
  const jobs = new Map<number, () => void>()
  const periods: number[] = []
  return {
    setInterval(handler: () => void, milliseconds: number): unknown {
      periods.push(milliseconds)
      const id = nextId++
      jobs.set(id, handler)
      return id
    },
    clearInterval(handle: unknown): void {
      jobs.delete(handle as number)
    },
    tick(): void {
      for (const handler of [...jobs.values()]) handler()
    },
    active(): number {
      return jobs.size
    },
    periods,
  }
}

/** 假页面：hidden 可改，事件自己派发。 */
const createFakePage = (hidden = false) => {
  const listeners = new Map<string, Set<() => void>>()
  const page: AutoSyncEventTarget & {
    hidden: boolean
    dispatch(type: string): void
    listenersOf(type: string): number
  } = {
    hidden,
    addEventListener(type: string, listener: () => void) {
      const set = listeners.get(type) ?? new Set<() => void>()
      set.add(listener)
      listeners.set(type, set)
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener)
    },
    dispatch(type: string) {
      for (const listener of [...(listeners.get(type) ?? [])]) listener()
    },
    listenersOf(type: string) {
      return listeners.get(type)?.size ?? 0
    },
  }
  return page
}

const createScheduler = (document = createFakePage()) => {
  const timers = createFakeTimers()
  const reasons: string[] = []
  const window = createFakePage()
  const scheduler = createAutoSyncScheduler({
    document,
    window,
    setInterval: timers.setInterval,
    clearInterval: timers.clearInterval,
    trigger: (reason) => reasons.push(reason),
  })
  return { document, window, timers, reasons, scheduler }
}

describe("自动同步：间隔与旧存值", () => {
  it("默认 30 分钟；档位是 0 / 30 分钟 / 1 / 2 / 6 小时", () => {
    expect(DEFAULT_AUTO_SYNC_MINUTES).toBe(30)
    expect(MIN_AUTO_SYNC_MINUTES).toBe(30)
    expect([...AUTO_SYNC_MINUTE_OPTIONS]).toEqual([0, 30, 60, 120, 360])
    expect(new Set(AUTO_SYNC_MINUTE_OPTIONS).size).toBe(AUTO_SYNC_MINUTE_OPTIONS.length)
  })

  it("归一：0 保持关闭，低于 30 分钟按 30 算，档位原值，其它回落默认", () => {
    expect(normalizeAutoSyncMinutes(0)).toBe(0)
    for (const minutes of [1, 10, 29, 30.5]) {
      expect(normalizeAutoSyncMinutes(minutes)).toBe(30)
    }
    for (const minutes of [30, 60, 120, 360]) {
      expect(normalizeAutoSyncMinutes(minutes)).toBe(minutes)
    }
    // 没有对应档位的正数就近向下落（例如 90 分钟 → 1 小时）
    for (const minutes of [90, 99]) {
      expect(normalizeAutoSyncMinutes(minutes)).toBe(60)
    }
    for (const rejected of [
      -1,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "60",
      null,
      undefined,
      true,
    ]) {
      expect(normalizeAutoSyncMinutes(rejected)).toBe(DEFAULT_AUTO_SYNC_MINUTES)
    }
  })

  it("旧存值单位是「小时」：0 仍是关闭，6 小时读成 360 分钟", () => {
    expect(legacyAutoSyncHoursToMinutes(0)).toBe(0)
    expect(legacyAutoSyncHoursToMinutes(6)).toBe(360)
    // 7~12 小时没有对应档位：就近落到 6 小时档（不崩，面板显示实际生效值）
    for (const hours of [7, 8, 9, 10, 11, 12]) {
      expect(legacyAutoSyncHoursToMinutes(hours)).toBe(360)
    }
    expect(legacyAutoSyncHoursToMinutes("6")).toBeUndefined()
  })

  it("读设置：新键优先；没有新键时翻译旧键；都没有用默认", () => {
    expect(resolveAutoSyncMinutes(60, 12)).toBe(60)
    expect(resolveAutoSyncMinutes(undefined, 6)).toBe(360)
    expect(resolveAutoSyncMinutes(undefined, 0)).toBe(0)
    expect(resolveAutoSyncMinutes(undefined, undefined)).toBe(30)
  })

  it("存储读失败 / 脏值：回落默认，不崩、不猜", () => {
    // GM 读抛错时 createKeyValueStore 返回 undefined（真实适配层已兜底）。
    const throwing = createKeyValueStore({
      getValue: () => {
        throw new Error("GM 读失败")
      },
      setValue: () => {},
      deleteValue: () => {},
    })
    expect(throwing.get("jufe-algo.auto-sync-minutes")).toBeUndefined()
    expect(
      resolveAutoSyncMinutes(
        throwing.get("jufe-algo.auto-sync-minutes"),
        throwing.get("jufe-algo.auto-sync-hours"),
      ),
    ).toBe(DEFAULT_AUTO_SYNC_MINUTES)

    // 旧键被写坏（字符串/对象/数组/布尔/NaN/负数）同样回落默认。
    for (const dirty of ["6", {}, [], true, Number.NaN, -1]) {
      expect(resolveAutoSyncMinutes(dirty, dirty)).toBe(DEFAULT_AUTO_SYNC_MINUTES)
    }
  })

  it("节流状态被写坏时当空：类型不对的字段逐个丢弃", () => {
    expect(parseThrottleState(undefined)).toEqual({ day: "", count: 0 })
    expect(parseThrottleState("junk")).toEqual({ day: "", count: 0 })
    expect(parseThrottleState([])).toEqual({ day: "", count: 0 })
    expect(parseThrottleState({ day: 5, count: "3", lastAttemptAt: Number.NaN })).toEqual({
      day: "",
      count: 0,
    })
    expect(parseThrottleState({ day: DAY, count: 24.7, lastAttemptAt: noon })).toEqual({
      day: DAY,
      count: 24,
      lastAttemptAt: noon,
    })
  })

  it("文案：0=关闭，其余说分钟/小时", () => {
    expect(autoSyncIntervalLabel(0)).toBe("关闭")
    expect(autoSyncIntervalLabel(30)).toBe("30 分钟")
    expect(autoSyncIntervalLabel(60)).toBe("1 小时")
    expect(autoSyncIntervalLabel(360)).toBe("6 小时")
  })
})

describe("自动同步：到期判定", () => {
  it("关闭（0）永不同步；从未成功过则允许", () => {
    expect(
      shouldAutoSync({ minutes: 0, lastSuccessfulSyncAt: noon - 10 * MINUTE_MS, now: noon }),
    ).toBe(false)
    expect(shouldAutoSync({ minutes: 30, now: noon })).toBe(true)
  })

  it("29 分钟不同步、30 分钟同步（边界按最短间隔算）", () => {
    expect(
      shouldAutoSync({ minutes: 30, lastSuccessfulSyncAt: noon - 30 * MINUTE_MS + 1, now: noon }),
    ).toBe(false)
    expect(
      shouldAutoSync({ minutes: 30, lastSuccessfulSyncAt: noon - 30 * MINUTE_MS, now: noon }),
    ).toBe(true)
  })

  it("配置比最短间隔还小时，仍按 30 分钟算（手改存值也不越线）", () => {
    expect(
      shouldAutoSync({ minutes: 5, lastSuccessfulSyncAt: noon - 10 * MINUTE_MS, now: noon }),
    ).toBe(false)
    expect(
      shouldAutoSync({ minutes: 5, lastSuccessfulSyncAt: noon - 30 * MINUTE_MS, now: noon }),
    ).toBe(true)
  })
})

describe("自动同步：客户端节流", () => {
  const empty: AutoSyncThrottleState = { day: "", count: 0 }
  const throttleOf = (overrides: Partial<AutoSyncThrottleState>): AutoSyncThrottleState => ({
    ...empty,
    ...overrides,
  })

  it("关闭、正在同步、未到间隔都拒绝", () => {
    expect(decideAutoSync({ minutes: 0, now: noon, running: false, throttle: empty })).toBe("off")
    expect(
      decideAutoSync({
        minutes: 30,
        now: noon,
        lastSuccessfulSyncAt: noon - MINUTE_MS,
        running: false,
        throttle: empty,
      }),
    ).toBe("not-due")
    expect(
      decideAutoSync({
        minutes: 30,
        now: noon,
        lastSuccessfulSyncAt: noon - 30 * MINUTE_MS,
        running: true,
        throttle: empty,
      }),
    ).toBe("busy")
  })

  it("距上次自动触发不足 30 分钟不再触发（失败也不会连点）", () => {
    expect(
      decideAutoSync({
        minutes: 30,
        now: noon,
        lastSuccessfulSyncAt: noon - 30 * MINUTE_MS,
        running: false,
        throttle: throttleOf({ lastAttemptAt: noon - 10 * MINUTE_MS, day: DAY, count: 1 }),
      }),
    ).toBe("interval")
    expect(
      decideAutoSync({
        minutes: 30,
        now: noon,
        lastSuccessfulSyncAt: noon - 30 * MINUTE_MS,
        running: false,
        throttle: throttleOf({ lastAttemptAt: noon - 30 * MINUTE_MS, day: DAY, count: 1 }),
      }),
    ).toBe("ok")
  })

  it("当天已达 24 次就不再自动触发；换一天重新计数", () => {
    expect(
      decideAutoSync({
        minutes: 30,
        now: noon,
        lastSuccessfulSyncAt: noon - 30 * MINUTE_MS,
        running: false,
        throttle: throttleOf({ day: DAY, count: AUTO_SYNC_DAILY_LIMIT }),
      }),
    ).toBe("daily-limit")
    expect(
      decideAutoSync({
        minutes: 30,
        now: noon,
        lastSuccessfulSyncAt: noon - 30 * MINUTE_MS,
        running: false,
        throttle: throttleOf({ day: "2026-12-13", count: AUTO_SYNC_DAILY_LIMIT }),
      }),
    ).toBe("ok")
  })

  it("记账：同一天累加、跨天重置（按 UTC 天切）", () => {
    const first = recordAutoSyncAttempt(empty, noon)
    expect(first).toEqual({ lastAttemptAt: noon, day: utcDayKey(noon), count: 1 })
    const second = recordAutoSyncAttempt(first, noon + MINUTE_MS)
    expect(second.count).toBe(2)
    const nextDay = recordAutoSyncAttempt(second, noon + 24 * 60 * MINUTE_MS)
    expect(nextDay.count).toBe(1)
    expect(nextDay.day).not.toBe(second.day)
  })
})

describe("自动同步：页面生命周期", () => {
  it("可见时每 30 分钟复查一次；隐藏期间不触发", () => {
    const { document, timers, reasons, scheduler } = createScheduler()
    scheduler.start()
    expect(timers.periods).toEqual([AUTO_SYNC_TICK_MS])
    expect(AUTO_SYNC_TICK_MS).toBe(30 * 60 * 1000)

    timers.tick()
    expect(reasons).toHaveLength(1)
    expect(reasons[0]).not.toBe("")

    // 没派发事件、只是页面变隐藏：tick 也不能触发
    document.hidden = true
    timers.tick()
    expect(reasons).toHaveLength(1)
    scheduler.dispose()
  })

  it("隐藏时停掉复查并补一次；回到前台立刻补判并恢复复查", () => {
    const { document, timers, reasons, scheduler } = createScheduler()
    scheduler.start()
    expect(timers.active()).toBe(1)

    document.hidden = true
    document.dispatch("visibilitychange")
    expect(timers.active()).toBe(0) // 后台不空转
    expect(reasons).toHaveLength(1) // 切走前补一次

    document.hidden = false
    document.dispatch("visibilitychange")
    expect(reasons).toHaveLength(2) // 回前台立刻补判
    expect(timers.active()).toBe(1)

    timers.tick()
    expect(reasons).toHaveLength(3)
    scheduler.dispose()
  })

  it("pagehide 补一次并停表；pageshow（bfcache 恢复）重新起表", () => {
    const { document, window, timers, reasons, scheduler } = createScheduler()
    scheduler.start()

    window.dispatch("pagehide")
    expect(reasons).toHaveLength(1)
    expect(timers.active()).toBe(0)

    document.hidden = false
    window.dispatch("pageshow")
    expect(timers.active()).toBe(1)
    scheduler.dispose()
  })

  it("dispose 之后不再触发、也不再挂监听", () => {
    const { document, window, timers, reasons, scheduler } = createScheduler()
    scheduler.start()
    scheduler.dispose()

    expect(timers.active()).toBe(0)
    expect(document.listenersOf("visibilitychange")).toBe(0)
    expect(window.listenersOf("pagehide")).toBe(0)
    expect(window.listenersOf("pageshow")).toBe(0)

    timers.tick()
    document.hidden = true
    document.dispatch("visibilitychange")
    expect(reasons).toHaveLength(0)
  })
})

describe("自动同步停摆的原因", () => {
  it("只有当日达上限才需要解释；其它决策不打扰用户", () => {
    for (const decision of ["ok", "off", "busy", "not-due", "interval"] as const) {
      expect(autoSyncPausedNotice(decision)).toBe("")
    }
    const notice = autoSyncPausedNotice("daily-limit")
    expect(notice).toContain(String(AUTO_SYNC_DAILY_LIMIT))
    expect(notice.length).toBeGreaterThan(String(AUTO_SYNC_DAILY_LIMIT).length)
  })
})

describe("面板文案：按间隔生成且与关闭态区分", () => {
  it("开着页面时按间隔复查，关闭态不复用开启文案", () => {
    const enabled = autoSyncNoteText(30)
    const disabled = autoSyncNoteText(0)
    expect(enabled).toContain(autoSyncIntervalLabel(30))
    expect(enabled).toContain("最短 30 分钟")
    expect(enabled).toContain("每天最多自动同步 " + AUTO_SYNC_DAILY_LIMIT + " 次")
    expect(enabled).toContain("页面没开时不会同步")
    expect(enabled.length).toBeGreaterThan(autoSyncIntervalLabel(30).length)
    expect(autoSyncNoteText(60)).toContain(autoSyncIntervalLabel(60))
    expect(autoSyncNoteText(60)).not.toBe(enabled)
    expect(disabled).toContain("手动")
    expect(disabled).not.toContain(autoSyncIntervalLabel(30))
    expect(disabled).not.toContain("每天最多自动同步")
    expect(disabled).not.toBe(enabled)
    expect(disabled.trim().length).toBeGreaterThan(0)
  })
})
