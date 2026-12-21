// =============================================================================
// packages/userscript/src/autosync.ts — 自动同步的间隔、节流与页面生命周期
//
// 为什么单独一个文件：间隔/节流/触发时机要能脱离 DOM 与网络单测（假时钟），
// index.ts 只负责把 GM 存储、授权与 startSync 接上来。
//
// 口径（《数据从哪里来》）：服务端不存 OJ 密码，没有「定时帮学生抓」的能力——自动同步
// 只可能发生在洛谷/QOJ/AtCoder 页面开着（或关闭前）的时候。所以触发点有三个：
//   1. 页面打开时判一次（首次/刷新后）；
//   2. 页面可见期间每 30 分钟复查一次（学生一天只开半小时，靠这一条覆盖「交完题还在页面上」）；
//   3. 页面隐藏/关闭前补一次（学生通常交完就走，这是最常见的漏同步时机）。
// 客户端节流：同一平台 ≥30 分钟一次、每天 ≤24 次、正在同步时不重入——把
// 「服务端没有按小时配额」这件事在客户端自己兜住，避免把用户自己的令牌打到限流。
// =============================================================================

export const MINUTE_MS = 60 * 1000

/** 自动同步的最短间隔：存值手改/旧值都不得低于它。 */
export const MIN_AUTO_SYNC_MINUTES = 30
/** 默认间隔 30 分钟：学生一天只开半小时，太长的间隔等于没开自动同步。 */
export const DEFAULT_AUTO_SYNC_MINUTES = 30
/** 同一平台每天最多自动触发次数（手动同步不受限）。 */
export const AUTO_SYNC_DAILY_LIMIT = 24
/** 可见期间的复查节奏：每 30 分钟判一次是否该同步。 */
export const AUTO_SYNC_TICK_MS = 30 * MINUTE_MS

/** 面板下拉的可选间隔（分钟，0=关闭；顺序即展示顺序）。 */
export const AUTO_SYNC_MINUTE_OPTIONS: readonly number[] = [0, 30, 60, 120, 360]

/**
 * 归一自动同步间隔（分钟）：0=关闭（必须先判，否则会被下限钳成 30）；
 * 低于 30 分钟按 30 算；其余正数就近向下落到允许档位（90 分钟→1 小时，
 * 超过 6 小时→6 小时，旧存值 7~12 小时因此落到 6 小时档）；非数字回落默认 30。
 */
export function normalizeAutoSyncMinutes(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return DEFAULT_AUTO_SYNC_MINUTES
  if (value === 0) return 0
  const rounded = Math.round(value)
  if (rounded < MIN_AUTO_SYNC_MINUTES) return MIN_AUTO_SYNC_MINUTES
  let chosen = MIN_AUTO_SYNC_MINUTES
  for (const option of AUTO_SYNC_MINUTE_OPTIONS) {
    if (option > 0 && option <= rounded) chosen = option
  }
  return chosen
}

/**
 * 旧存值是「小时」（0=关闭，或 6~12）：换算成分钟后走同一套归一。
 * 非数字返回 undefined（调用方回落默认值，不猜用户意图）。
 */
export function legacyAutoSyncHoursToMinutes(hours: unknown): number | undefined {
  if (typeof hours !== "number" || !Number.isFinite(hours)) return undefined
  return normalizeAutoSyncMinutes(hours * 60)
}

/** 读设置：新键（分钟）优先；没有就翻译旧键（小时）；都没有用默认 30 分钟。 */
export function resolveAutoSyncMinutes(storedMinutes: unknown, legacyHours: unknown): number {
  if (typeof storedMinutes === "number" && Number.isFinite(storedMinutes)) {
    return normalizeAutoSyncMinutes(storedMinutes)
  }
  const migrated = legacyAutoSyncHoursToMinutes(legacyHours)
  return migrated ?? DEFAULT_AUTO_SYNC_MINUTES
}

/** 面板文案：0=关闭；其余按分钟/小时说人话（30 分钟、1 小时、2 小时、6 小时）。 */
export function autoSyncIntervalLabel(minutes: number): string {
  if (minutes === 0) return "关闭"
  if (minutes < 60) return minutes + " 分钟"
  const hours = minutes / 60
  return Number.isInteger(hours) ? hours + " 小时" : minutes + " 分钟"
}

/** 到点判定：0=关闭；未成功过→可以；距上次成功 ≥ 间隔→可以。 */
export function shouldAutoSync(input: {
  minutes: number
  lastSuccessfulSyncAt?: number
  now: number
}): boolean {
  if (input.minutes === 0) return false
  const effectiveMinutes = Math.max(MIN_AUTO_SYNC_MINUTES, input.minutes)
  if (input.lastSuccessfulSyncAt === undefined) return true
  return input.now - input.lastSuccessfulSyncAt >= effectiveMinutes * MINUTE_MS
}

/** 每日计数按 UTC 天切（跨时区的「今天」没有统一口径，按 UTC 只用于节流）。 */
export function utcDayKey(now: number): string {
  return new Date(now).toISOString().slice(0, 10)
}

/** 客户端节流状态（由 index 持久化到 GM 存储，按 origin+平台分键）。 */
export interface AutoSyncThrottleState {
  /** 上次自动触发的时间（成功或失败都算）：失败后不更新 lastSuccess，靠它挡住连点。 */
  lastAttemptAt?: number
  /** 计数所属日期（UTC，YYYY-MM-DD）。 */
  day: string
  /** 当天已自动触发次数。 */
  count: number
}

export type AutoSyncDecision = "ok" | "off" | "busy" | "not-due" | "interval" | "daily-limit"

/**
 * 一次自动触发是否允许。顺序即语义：
 * 关闭 → 正在同步（不重入）→ 距上次成功未到间隔（含「隐藏不足 30 分钟」）
 * → 距上次自动触发不足 30 分钟（失败也挡住）→ 当天已达 24 次。
 */
export function decideAutoSync(input: {
  minutes: number
  now: number
  lastSuccessfulSyncAt?: number
  running: boolean
  throttle: AutoSyncThrottleState
}): AutoSyncDecision {
  if (input.minutes === 0) return "off"
  if (input.running) return "busy"
  if (
    !shouldAutoSync({
      minutes: input.minutes,
      lastSuccessfulSyncAt: input.lastSuccessfulSyncAt,
      now: input.now,
    })
  ) {
    return "not-due"
  }
  const lastAttemptAt = input.throttle.lastAttemptAt
  if (
    lastAttemptAt !== undefined &&
    Number.isFinite(lastAttemptAt) &&
    input.now - lastAttemptAt < MIN_AUTO_SYNC_MINUTES * MINUTE_MS
  ) {
    return "interval"
  }
  const day = utcDayKey(input.now)
  const count = input.throttle.day === day ? input.throttle.count : 0
  if (count >= AUTO_SYNC_DAILY_LIMIT) return "daily-limit"
  return "ok"
}

/** 面板上「自动同步为什么停了」的原因：只在需要解释时返回非空。 */
export function autoSyncPausedNotice(decision: AutoSyncDecision): string {
  if (decision !== "daily-limit") return ""
  return (
    "今天已自动同步 " +
    AUTO_SYNC_DAILY_LIMIT +
    " 次，达到每日上限：自动同步暂停到明天；现在想同步请手动点「开始同步」。"
  )
}

/**
 * 解析 GM 里存的节流状态：坏数据（缺失 / 字符串 / 字段类型不对 / 负数）一律当空，
 * 不抛错、不把脏值带进判定（存储读失败时 createKeyValueStore 已经返回 undefined）。
 */
export function parseThrottleState(raw: unknown): AutoSyncThrottleState {
  if (!raw || typeof raw !== "object") return { day: "", count: 0 }
  const record = raw as Record<string, unknown>
  const lastAttemptAt = record.lastAttemptAt
  const day = record.day
  const count = record.count
  return {
    lastAttemptAt:
      typeof lastAttemptAt === "number" && Number.isFinite(lastAttemptAt)
        ? lastAttemptAt
        : undefined,
    day: typeof day === "string" ? day : "",
    count: typeof count === "number" && Number.isFinite(count) && count > 0 ? Math.floor(count) : 0,
  }
}

/** 记一次自动触发：跨天重置计数，同一天累加。 */
export function recordAutoSyncAttempt(
  throttle: AutoSyncThrottleState,
  now: number,
): AutoSyncThrottleState {
  const day = utcDayKey(now)
  return {
    lastAttemptAt: now,
    day,
    count: (throttle.day === day ? throttle.count : 0) + 1,
  }
}

/** 页面生命周期的最小接口（document 与 window 各取需要的部分，便于假对象测试）。 */
export interface AutoSyncEventTarget {
  addEventListener(type: string, listener: () => void): void
  removeEventListener(type: string, listener: () => void): void
  readonly hidden?: boolean
}

export interface AutoSyncSchedulerOptions {
  document: AutoSyncEventTarget
  window: AutoSyncEventTarget
  setInterval: (handler: () => void, milliseconds: number) => unknown
  clearInterval: (handle: unknown) => void
  /**
   * 该判一次了：调用方负责完整判定（关闭/节流/正在同步/授权）后决定是否真的同步。
   * 这里只负责「什么时候该看」。
   */
  trigger: (reason: string) => void
  tickMs?: number
}

export interface AutoSyncScheduler {
  start(): void
  stop(): void
  dispose(): void
}

/**
 * 页面生命周期调度：可见时每 tickMs 复查一次；隐藏/关闭前补一次；回到前台立刻补判。
 * 隐藏期间周期复查停摆（定时器也停），避免在后台空转。
 */
export function createAutoSyncScheduler(options: AutoSyncSchedulerOptions): AutoSyncScheduler {
  const tickMs = options.tickMs ?? AUTO_SYNC_TICK_MS
  let handle: unknown
  let disposed = false

  const tick = (): void => {
    if (disposed || options.document.hidden === true) return
    options.trigger("开始自动同步…")
  }
  const start = (): void => {
    if (disposed || handle !== undefined || options.document.hidden === true) return
    handle = options.setInterval(tick, tickMs)
  }
  const stop = (): void => {
    if (handle === undefined) return
    options.clearInterval(handle)
    handle = undefined
  }
  const onVisibilityChange = (): void => {
    if (disposed) return
    if (options.document.hidden === true) {
      stop()
      options.trigger("页面切到后台，补一次同步…")
      return
    }
    options.trigger("页面回到前台，检查是否需要同步…")
    start()
  }
  const onPageHide = (): void => {
    if (disposed) return
    stop()
    options.trigger("页面即将关闭，补一次同步…")
  }
  const onPageShow = (): void => {
    if (disposed || options.document.hidden === true) return
    start()
  }

  options.document.addEventListener("visibilitychange", onVisibilityChange)
  options.window.addEventListener("pagehide", onPageHide)
  options.window.addEventListener("pageshow", onPageShow)

  return {
    start,
    stop,
    dispose() {
      if (disposed) return
      disposed = true
      stop()
      options.document.removeEventListener("visibilitychange", onVisibilityChange)
      options.window.removeEventListener("pagehide", onPageHide)
      options.window.removeEventListener("pageshow", onPageShow)
    },
  }
}
