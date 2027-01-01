/**
 * 同步进度面板（ui.ts）单测：主按钮状态机 + 动作回传。
 * Shadow DOM 的具体结构不在这里锁——产物形态交 build.mjs --check，真机交互交油猴验证清单。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import {
  autoSyncNoteText,
  cooldownText,
  formatRelativeTime,
  mountSyncPanel,
  primaryActionFor,
  type SyncPanelAction,
  type SyncPanelView,
} from "../src/ui"
import {
  AUTO_SYNC_MINUTE_OPTIONS,
  autoSyncIntervalLabel,
  autoSyncPausedNotice,
} from "../src/autosync"
import { createInitialProgress, type SyncProgress } from "../src/sync"

const view = (overrides: Partial<SyncProgress> = {}, authorized = true): SyncPanelView => ({
  progress: { ...createInitialProgress("LUOGU"), ...overrides },
  authorized,
  platformLabel: "洛谷",
  expiresAt: "2026-12-09T00:00:00.000Z",
})

const panels: Array<{ destroy(): void }> = []

afterEach(() => {
  for (const panel of panels.splice(0)) panel.destroy()
  document.body.innerHTML = ""
})

describe("ui：主按钮状态机", () => {
  it("状态决定主按钮动作、禁用态，且每个状态都有可展示文案", () => {
    const cases: Array<{
      phase: SyncProgress["phase"]
      authorized: boolean
      action: SyncPanelAction
      disabled: boolean
    }> = [
      { phase: "idle", authorized: false, action: "connect", disabled: false },
      { phase: "idle", authorized: true, action: "sync", disabled: false },
      { phase: "syncing", authorized: true, action: "pause", disabled: false },
      { phase: "cooldown", authorized: true, action: "retry", disabled: true },
      { phase: "completed", authorized: true, action: "sync", disabled: false },
      { phase: "paused", authorized: false, action: "connect", disabled: false },
    ]
    for (const item of cases) {
      const primary = primaryActionFor(view({ phase: item.phase }, item.authorized))
      const label = item.phase + "/" + String(item.authorized)
      expect(primary.action, label).toBe(item.action)
      expect(primary.disabled, label).toBe(item.disabled)
      expect(primary.label.trim().length, label).toBeGreaterThan(0)
    }
  })

  it("冷却倒计时：按秒/分钟给出可展示文案，过期后为空", () => {
    expect(cooldownText(undefined, 0)).toBe("")
    expect(cooldownText(500, 1000)).toBe("")
    const seconds = cooldownText(30_000, 0)
    const minutes = cooldownText(180_000, 0)
    expect(seconds).toContain("30")
    expect(seconds.length).toBeGreaterThan("30".length)
    expect(minutes).toContain("3")
    expect(minutes.length).toBeGreaterThan("3".length)
    expect(minutes).not.toBe(seconds)
  })
})

describe("ui：面板动作回传", () => {
  it("进行中点主按钮回传 pause；toggle 控制面板可见性", () => {
    const onAction = vi.fn()
    const panel = mountSyncPanel({ document, countdown: false, onAction })
    panels.push(panel)

    panel.update(view({ phase: "syncing", pagesReceived: 2, totalPages: 5 }))
    expect(panel.isOpen()).toBe(false)
    panel.toggle(true)
    expect(panel.isOpen()).toBe(true)
    const primary = panel.host.shadowRoot?.querySelector(
      '[data-action="primary"]',
    ) as HTMLButtonElement
    primary.click()
    expect(onAction).toHaveBeenCalledWith("pause")
  })

  it("已授权时忘记授权回传 forget；destroy 移除 host", () => {
    const onAction = vi.fn()
    const panel = mountSyncPanel({ document, countdown: false, onAction })
    panel.update(view({ phase: "idle" }, true))
    const forget = panel.host.shadowRoot?.querySelector(
      '[data-action="forget"]',
    ) as HTMLButtonElement
    forget.click()
    expect(onAction).toHaveBeenCalledWith("forget")
    const host = panel.host
    panel.destroy()
    expect(document.body.contains(host)).toBe(false)
  })
})

describe("ui：自动同步间隔选项", () => {
  it("档位是 0/30 分钟/1/2/6 小时；默认 30 分钟；旧分钟值归一到档位", () => {
    const onAutoSyncChange = vi.fn()
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      autoSyncMinutes: 10,
      onAutoSyncChange,
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }))
    const select = panel.host.shadowRoot?.querySelector(
      'select[data-setting="auto-sync-minutes"]',
    ) as HTMLSelectElement
    const options = [...select.options]
    expect(options.map((option) => option.value)).toEqual(["0", "30", "60", "120", "360"])
    expect(options.map((option) => option.textContent)).toEqual(
      AUTO_SYNC_MINUTE_OPTIONS.map((minutes) => autoSyncIntervalLabel(minutes)),
    )
    // 10 分钟低于最短间隔：落到 30 分钟
    expect(select.value).toBe("30")

    const note = panel.host.shadowRoot?.querySelector('[data-testid="auto-sync-note"]')
    expect(note?.textContent).toBe(autoSyncNoteText(30))

    select.value = "0"
    select.dispatchEvent(new Event("change"))
    expect(onAutoSyncChange).toHaveBeenLastCalledWith(0)
    expect(note?.textContent).toBe(autoSyncNoteText(0))

    select.value = "360"
    select.dispatchEvent(new Event("change"))
    expect(onAutoSyncChange).toHaveBeenLastCalledWith(360)
    expect(note?.textContent).toBe(autoSyncNoteText(360))
  })
})

describe("ui：自动同步停摆原因", () => {
  it("当日达上限：面板上能看见原因；恢复后隐藏", () => {
    const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
    panels.push(panel)
    panel.update({
      ...view({ phase: "idle" }),
      autoSyncNotice: autoSyncPausedNotice("daily-limit"),
    })
    panel.toggle(true)
    const note = panel.host.shadowRoot?.querySelector(
      '[data-testid="auto-sync-paused"]',
    ) as HTMLElement
    expect(note.hidden).toBe(false)
    expect(note.textContent).toContain("24")
    expect(note.textContent?.trim().length).toBeGreaterThan(2)

    panel.update(view({ phase: "idle" }))
    expect(note.hidden).toBe(true)
  })
})

describe("ui：检查更新入口", () => {
  it("显示当前版本；点击后 busy，完成后展示结果并恢复按钮", async () => {
    let resolveUpdate: (message: string) => void = () => {}
    const onCheckUpdate = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveUpdate = resolve
        }),
    )
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      version: "0.3.2",
      onCheckUpdate,
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }))
    panel.toggle(true)
    const shadow = panel.host.shadowRoot
    expect(shadow?.querySelector(".version")?.textContent).toContain("0.3.2")
    const button = shadow?.querySelector('[data-action="check-update"]') as HTMLButtonElement
    const idleLabel = button.textContent?.trim() ?? ""
    expect(idleLabel.length).toBeGreaterThan(0)

    button.click()
    button.click()
    expect(onCheckUpdate).toHaveBeenCalledTimes(1)
    expect(button.disabled).toBe(true)
    const busyLabel = button.textContent?.trim() ?? ""
    expect(busyLabel.length).toBeGreaterThan(0)
    expect(busyLabel).not.toBe(idleLabel)

    const updateResult = "当前已是最新版本 v0.3.2"
    resolveUpdate(updateResult)
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    expect(button.textContent?.trim()).toBe(idleLabel)
    expect(shadow?.querySelector('[data-testid="update-note"]')?.textContent).toContain(
      updateResult,
    )
  })

  it("检查失败时给出失败提示", async () => {
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      onCheckUpdate: vi.fn(() => Promise.reject(new Error("network"))),
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }))
    panel.toggle(true)
    const shadow = panel.host.shadowRoot
    const button = shadow?.querySelector('[data-action="check-update"]') as HTMLButtonElement
    button.click()
    const busyNote = shadow?.querySelector('[data-testid="update-note"]')?.textContent?.trim() ?? ""
    expect(busyNote.length).toBeGreaterThan(0)
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    const note = shadow?.querySelector('[data-testid="update-note"]')?.textContent?.trim() ?? ""
    expect(note.length).toBeGreaterThan(0)
    expect(note).not.toBe(busyNote)
    expect(note).toContain("失败")
  })
})

describe("ui：上次同步 / 拖动吸附 / 自动收起", () => {
  it("上次同步：有记录显示相对时间并 60s 刷新，无记录隐藏", () => {
    vi.useFakeTimers()
    try {
      let now = 1_000_000_000
      const panel = mountSyncPanel({
        document,
        countdown: false,
        onAction: vi.fn(),
        now: () => now,
      })
      panels.push(panel)
      const lastSync = panel.host.shadowRoot?.querySelector(
        '[data-testid="last-sync"]',
      ) as HTMLElement
      const syncedAt = now - 5 * 60_000
      panel.update({
        ...view({ phase: "idle" }),
        lastSuccessAt: syncedAt,
      })
      expect(lastSync.hidden).toBe(false)
      const initialText = lastSync.textContent ?? ""
      expect(initialText).toContain("5")
      expect(initialText).toContain(formatRelativeTime(syncedAt, now))

      now += 60 * 60_000
      vi.advanceTimersByTime(60_000)
      const refreshedText = lastSync.textContent ?? ""
      expect(refreshedText).toContain("1")
      expect(refreshedText).toContain(formatRelativeTime(syncedAt, now))
      expect(refreshedText).not.toBe(initialText)

      panel.update({ ...view({ phase: "idle" }), lastSuccessAt: undefined })
      expect(lastSync.hidden).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it("位置：读取保存的左侧位置；拖动到右侧后吸附并持久化", async () => {
    const position = {
      get: vi.fn(() => ({ side: "left", offsetY: 120 })),
      set: vi.fn(),
    }
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      position,
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }))
    await Promise.resolve()

    expect(panel.host.dataset.side).toBe("left")
    const rootElement = panel.host.shadowRoot?.querySelector(".root") as HTMLElement
    expect(rootElement.style.transform).toContain("120px")

    const capsule = panel.host.shadowRoot?.querySelector(".capsule") as HTMLElement
    capsule.dispatchEvent(
      new MouseEvent("mousedown", { button: 0, clientX: 10, clientY: 120, bubbles: true }),
    )
    document.dispatchEvent(
      new MouseEvent("mousemove", { clientX: 900, clientY: 220, bubbles: true }),
    )
    document.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }))

    expect(position.set).toHaveBeenCalledTimes(1)
    expect(position.set.mock.calls[0][0]).toEqual({ side: "right", offsetY: 220 })
    expect(panel.host.dataset.side).toBe("right")
  })

  it("同步完成后 2.5s 自动收起（收起动画 180ms 后隐藏）", () => {
    vi.useFakeTimers()
    try {
      const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
      panels.push(panel)
      panel.update(view({ phase: "idle" }))
      panel.toggle(true)
      expect(panel.isOpen()).toBe(true)

      panel.update(view({ phase: "completed" }))
      vi.advanceTimersByTime(2499)
      expect(panel.isOpen()).toBe(true)
      vi.advanceTimersByTime(1)
      expect(panel.isOpen()).toBe(false)
      vi.advanceTimersByTime(180)
      expect((panel.host.shadowRoot?.querySelector(".card") as HTMLElement).hidden).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })
})
