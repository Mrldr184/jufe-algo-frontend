/**
 * 同步进度面板（ui.ts）单测：主按钮状态机 + 引导/进度/错误/中断/完成文案 + 动作回传。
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
import { copy } from "../src/copy"
import { createInitialProgress } from "../src/sync"

const view = (
  overrides: Partial<SyncPanelView["progress"]> = {},
  authorized = true,
): SyncPanelView => ({
  progress: { ...createInitialProgress("LUOGU"), ...overrides },
  authorized,
  platformLabel: "洛谷",
})

const panels: Array<{ destroy(): void }> = []

afterEach(() => {
  for (const panel of panels.splice(0)) panel.destroy()
  document.body.innerHTML = ""
})

const byTestId = (panel: ReturnType<typeof mountSyncPanel>, id: string): HTMLElement =>
  panel.host.shadowRoot?.querySelector('[data-testid="' + id + '"]') as HTMLElement

const byAction = (panel: ReturnType<typeof mountSyncPanel>, name: string): HTMLElement =>
  panel.host.shadowRoot?.querySelector('[data-action="' + name + '"]') as HTMLElement

describe("ui：主按钮状态机", () => {
  it("状态决定主按钮动作、禁用态与文案", () => {
    const cases: Array<{
      phase: SyncPanelView["progress"]["phase"]
      authorized: boolean
      action: SyncPanelAction
      label: string
      disabled: boolean
    }> = [
      {
        phase: "idle",
        authorized: false,
        action: "connect",
        label: copy.buttons.connect,
        disabled: false,
      },
      {
        phase: "idle",
        authorized: true,
        action: "sync",
        label: copy.buttons.sync,
        disabled: false,
      },
      {
        phase: "starting",
        authorized: true,
        action: "pause",
        label: copy.buttons.pause,
        disabled: false,
      },
      {
        phase: "syncing",
        authorized: true,
        action: "pause",
        label: copy.buttons.pause,
        disabled: false,
      },
      {
        phase: "restarting",
        authorized: true,
        action: "pause",
        label: copy.buttons.pause,
        disabled: false,
      },
      {
        phase: "cooldown",
        authorized: true,
        action: "retry",
        label: copy.buttons.cooldown,
        disabled: true,
      },
      {
        phase: "completed",
        authorized: true,
        action: "sync",
        label: copy.buttons.syncAgain,
        disabled: false,
      },
      {
        phase: "paused",
        authorized: false,
        action: "connect",
        label: copy.buttons.connect,
        disabled: false,
      },
      {
        phase: "paused",
        authorized: true,
        action: "resume",
        label: copy.buttons.resume,
        disabled: false,
      },
      {
        phase: "interrupted",
        authorized: true,
        action: "resume",
        label: copy.buttons.resume,
        disabled: false,
      },
      {
        phase: "error",
        authorized: true,
        action: "retry",
        label: copy.buttons.retry,
        disabled: false,
      },
      {
        phase: "error",
        authorized: false,
        action: "connect",
        label: copy.buttons.connect,
        disabled: false,
      },
    ]
    for (const item of cases) {
      const primary = primaryActionFor(view({ phase: item.phase }, item.authorized))
      const label = item.phase + "/" + String(item.authorized)
      expect(primary.action, label).toBe(item.action)
      expect(primary.label, label).toBe(item.label)
      expect(primary.disabled, label).toBe(item.disabled)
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

describe("ui：首次未连接引导与已连接未同步", () => {
  it("未连接：显示三步引导与信任说明，隐藏并禁用自动同步，主按钮「连接 JUFE Algo」", () => {
    const onAutoSyncChange = vi.fn()
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      onAutoSyncChange,
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }, false))
    panel.toggle(true)

    const guide = byTestId(panel, "connect-guide")
    expect(guide.hidden).toBe(false)
    const guideText = guide.textContent ?? ""
    expect(guideText).toContain("在当前页面登录")
    expect(guideText).toContain("连接 JUFE Algo")
    expect(guideText).toContain("发起授权")
    expect(guideText).toContain("回到本页会立即开始同步")
    const trust = byTestId(panel, "trust-note")
    expect(trust.textContent).toContain("只读取提交记录（题号/结果/语言/时间）")
    expect(trust.textContent).toContain("不上传代码")
    expect(trust.textContent).toContain("不读取密码")

    const select = panel.host.shadowRoot?.querySelector(
      'select[data-setting="auto-sync-minutes"]',
    ) as HTMLSelectElement
    expect((select.closest(".settings") as HTMLElement).hidden).toBe(true)
    expect(select.disabled).toBe(true)
    // 未连接时不可改自动同步设置
    select.value = "60"
    select.dispatchEvent(new Event("change"))
    expect(onAutoSyncChange).not.toHaveBeenCalled()

    expect(byAction(panel, "forget").hidden).toBe(true)
    expect(byTestId(panel, "forget-note").hidden).toBe(true)
    expect(byTestId(panel, "sync-status").textContent).toBe(copy.auth.idle)
    const primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("连接 JUFE Algo")
    expect(primary.dataset.intent).toBe("connect")
  })

  it("已连接未同步：显示「立即同步」与自动同步设置，不再展示凭据有效期", () => {
    const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
    panels.push(panel)
    panel.update(view({ phase: "idle" }, true))
    panel.toggle(true)

    expect(byTestId(panel, "connect-guide").hidden).toBe(true)
    const select = panel.host.shadowRoot?.querySelector(
      'select[data-setting="auto-sync-minutes"]',
    ) as HTMLSelectElement
    expect((select.closest(".settings") as HTMLElement).hidden).toBe(false)
    expect(select.disabled).toBe(false)
    expect(byTestId(panel, "sync-status").textContent).toBe(copy.status.connectedIdle)
    expect(byTestId(panel, "sync-status").textContent).toContain("开启自动同步后")
    expect(byTestId(panel, "sync-status").textContent).not.toContain("以后打开页面会自动同步")
    expect(byTestId(panel, "sync-meta").textContent).not.toContain("凭据有效至")
    expect(byTestId(panel, "sync-meta").textContent).not.toContain("凭据")
    expect(panel.host.shadowRoot?.textContent).not.toContain("90 天")
    const primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("立即同步")
    expect(primary.dataset.intent).toBe("sync")
  })
})

describe("ui：同步中 / 完成 / 中断 / 错误", () => {
  it("同步中：显示页码与已上传条数、保持本页打开提示、主按钮「暂停」", () => {
    const onAction = vi.fn()
    const panel = mountSyncPanel({ document, countdown: false, onAction })
    panels.push(panel)
    panel.update(
      view(
        {
          phase: "syncing",
          nextPage: 2,
          totalPages: 5,
          pagesReceived: 1,
          recordsReceived: 3,
          message: copy.sync.reading(2),
        },
        true,
      ),
    )
    panel.toggle(true)

    const meta = byTestId(panel, "sync-meta").textContent ?? ""
    expect(meta).toContain("平台：洛谷")
    expect(meta).toContain("第 2/5 页")
    expect(meta).toContain("已上传 1 页 / 3 条")
    expect(meta).not.toContain("凭据有效至")
    const hint = byTestId(panel, "sync-hint")
    expect(hint.hidden).toBe(false)
    expect(hint.textContent).toBe("同步时请保持本页打开。")
    expect(byTestId(panel, "sync-status").textContent).toBe(copy.sync.reading(2))
    const primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("暂停")
    primary.click()
    expect(onAction).toHaveBeenCalledWith("pause")
  })

  it("完成：成功反馈带条数/页数，2.5s 自动收起", () => {
    vi.useFakeTimers()
    try {
      const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
      panels.push(panel)
      panel.update(view({ phase: "idle" }, true))
      panel.toggle(true)
      expect(panel.isOpen()).toBe(true)

      panel.update(
        view(
          {
            phase: "completed",
            pagesReceived: 2,
            recordsReceived: 5,
            totalPages: 2,
            message: copy.sync.completed(2, 5),
          },
          true,
        ),
      )
      expect(byTestId(panel, "sync-status").textContent).toContain("同步完成")
      expect(byTestId(panel, "sync-status").textContent).toContain("5 条")
      expect(byTestId(panel, "sync-status").textContent).toContain("2 页")
      expect(byTestId(panel, "sync-status").dataset.tone).toBe("success")
      expect(byTestId(panel, "sync-meta").textContent).toContain("已上传 2 页 / 5 条")
      const primary = byAction(panel, "primary") as HTMLButtonElement
      expect(primary.textContent).toBe("再次同步")
      expect(primary.dataset.intent).toBe("sync")

      vi.advanceTimersByTime(2499)
      expect(panel.isOpen()).toBe(true)
      vi.advanceTimersByTime(1)
      expect(panel.isOpen()).toBe(false)
      vi.advanceTimersByTime(180)
      expect((panel.host.shadowRoot?.querySelector(".card") as HTMLElement).hidden).toBe(true)
      // 2.5s 只是收起面板，不改变同步状态：再次展开仍是已完成 +「再次同步」
      panel.toggle(true)
      expect(byAction(panel, "primary").textContent).toBe("再次同步")
      expect(byTestId(panel, "sync-status").dataset.tone).toBe("success")
    } finally {
      vi.useRealTimers()
    }
  })

  it("中断/会话结束：中性可操作态、主按钮「继续同步」、不提示重新授权", () => {
    const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
    panels.push(panel)
    panel.update(
      view(
        {
          phase: "interrupted",
          nextPage: 2,
          totalPages: 5,
          pagesReceived: 1,
          recordsReceived: 3,
          message: copy.sync.interrupted,
        },
        true,
      ),
    )
    panel.toggle(true)

    const status = byTestId(panel, "sync-status")
    expect(status.textContent).toBe(copy.sync.interrupted)
    expect(status.textContent).toContain("开启自动同步时")
    expect(status.textContent).toContain("也可点「继续同步」")
    expect(status.textContent).not.toContain("下次打开页面会自动继续")
    expect(status.textContent).not.toContain("重新授权")
    expect(status.dataset.tone).toBe("neutral")
    expect(
      panel.host.shadowRoot?.querySelector(".capsule-status")?.getAttribute("data-state"),
    ).toBe("interrupted")
    const primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("继续同步")
    expect(primary.dataset.intent).toBe("resume")
    expect(primary.disabled).toBe(false)
    expect(byTestId(panel, "sync-next-step").hidden).toBe(true)
  })

  it("真错误：错误颜色 + 原因 + 下一步，保留「检查更新」入口", () => {
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      onCheckUpdate: vi.fn(async () => "当前已是最新版本 v0.5.0"),
    })
    panels.push(panel)
    panel.update(
      view(
        {
          phase: "error",
          errorCode: "LOGIN_REQUIRED",
          message: copy.errors.loginRequired.reason,
          nextStep: copy.errors.loginRequired.nextStep,
        },
        true,
      ),
    )
    panel.toggle(true)

    const status = byTestId(panel, "sync-status")
    expect(status.textContent).toBe(copy.errors.loginRequired.reason)
    expect(status.dataset.tone).toBe("error")
    const nextStep = byTestId(panel, "sync-next-step")
    expect(nextStep.hidden).toBe(false)
    expect(nextStep.textContent).toBe(copy.errors.loginRequired.nextStep)
    const primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("重试")
    expect(primary.dataset.intent).toBe("retry")
    const updateButton = byAction(panel, "check-update") as HTMLButtonElement
    expect(updateButton.hidden).toBe(false)
    expect(updateButton.disabled).toBe(false)
  })

  it("冷却：倒计时中显示禁用的「稍后重试」，结束后恢复可点的「重试」", () => {
    let now = 1_000_000
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      now: () => now,
    })
    panels.push(panel)
    const cooling = view(
      { phase: "cooldown", retryAt: now + 5_000, pagesReceived: 1, recordsReceived: 3 },
      true,
    )
    panel.update(cooling)
    panel.toggle(true)
    let primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("稍后重试")
    expect(primary.disabled).toBe(true)
    expect(primary.dataset.intent).toBe("retry")
    expect(byTestId(panel, "sync-meta").textContent).toContain("秒后可重试")

    now += 6_000
    panel.update(cooling)
    primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("重试")
    expect(primary.disabled).toBe(false)
    expect(primary.dataset.intent).toBe("retry")
    expect(byTestId(panel, "sync-meta").textContent).not.toContain("秒后可重试")
  })

  it("错误下一步的按钮名与当前状态主按钮一致", () => {
    expect(copy.errors.accountMismatch.nextStep).toContain("「重试」")
    expect(copy.errors.accountMismatch.nextStep).toContain("清除本机连接")
    expect(copy.errors.accountConflict.nextStep).toContain("清除本机连接")
    expect(copy.errors.riskVersion.nextStep).toContain("清除本机连接")
    expect(copy.errors.notFound.nextStep).toContain("「重试」")
    expect(copy.errors.notFound.nextStep).not.toContain("继续同步")
    expect(copy.errors.noSession.nextStep).toContain("「重试」")
    expect(copy.errors.noSession.nextStep).not.toContain("立即同步")
    expect(copy.errors.rateLimited.nextStep).toContain("稍后重试")
    expect(copy.errors.rateLimited.nextStep).toContain("「重试」")

    const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
    panels.push(panel)
    panel.update(
      view(
        {
          phase: "error",
          message: copy.errors.notFound.reason,
          nextStep: copy.errors.notFound.nextStep,
        },
        true,
      ),
    )
    expect((byAction(panel, "primary") as HTMLButtonElement).textContent).toBe("重试")
  })

  it("授权失效/撤销：回到未连接引导，下一步是重新连接而不是重新授权", () => {
    const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
    panels.push(panel)
    panel.update(
      view(
        {
          phase: "error",
          errorCode: "PLUGIN_AUTHORIZATION_INVALID",
          message: copy.errors.authorizationInvalid.reason,
          nextStep: copy.errors.authorizationInvalid.nextStep,
        },
        false,
      ),
    )
    panel.toggle(true)

    expect(byTestId(panel, "connect-guide").hidden).toBe(false)
    expect(byTestId(panel, "sync-status").dataset.tone).toBe("error")
    const nextStep = byTestId(panel, "sync-next-step").textContent ?? ""
    expect(nextStep).toContain("连接 JUFE Algo")
    expect(nextStep).toContain("重新连接")
    expect(nextStep).not.toContain("重新授权")
    const primary = byAction(panel, "primary") as HTMLButtonElement
    expect(primary.textContent).toBe("连接 JUFE Algo")
    expect(primary.dataset.intent).toBe("connect")
  })
})

describe("ui：面板动作回传与清除本机连接", () => {
  it("「清除本机连接」回传 forget，旁注只清本机并指向网页「管理授权」", () => {
    const onAction = vi.fn()
    const panel = mountSyncPanel({ document, countdown: false, onAction })
    panels.push(panel)
    panel.update(view({ phase: "idle" }, true))
    panel.toggle(true)
    const forget = byAction(panel, "forget") as HTMLButtonElement
    expect(forget.textContent).toBe("清除本机连接")
    const note = byTestId(panel, "forget-note")
    expect(note.hidden).toBe(false)
    expect(note.textContent).toContain("只清除本机保存的连接")
    expect(note.textContent).toContain("管理授权")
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
    panel.update(view({ phase: "idle" }, true))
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

    const note = byTestId(panel, "auto-sync-note")
    expect(note.textContent).toBe(autoSyncNoteText(30))

    select.value = "0"
    select.dispatchEvent(new Event("change"))
    expect(onAutoSyncChange).toHaveBeenLastCalledWith(0)
    expect(note.textContent).toBe(autoSyncNoteText(0))

    select.value = "360"
    select.dispatchEvent(new Event("change"))
    expect(onAutoSyncChange).toHaveBeenLastCalledWith(360)
    expect(note.textContent).toBe(autoSyncNoteText(360))
  })
})

describe("ui：自动同步停摆原因", () => {
  it("当日达上限：面板上能看见原因；恢复后隐藏", () => {
    const panel = mountSyncPanel({ document, countdown: false, onAction: vi.fn() })
    panels.push(panel)
    panel.update({
      ...view({ phase: "idle" }, true),
      autoSyncNotice: autoSyncPausedNotice("daily-limit"),
    })
    panel.toggle(true)
    const note = byTestId(panel, "auto-sync-paused")
    expect(note.hidden).toBe(false)
    expect(note.textContent).toContain("24")
    expect(note.textContent?.trim().length).toBeGreaterThan(2)

    panel.update(view({ phase: "idle" }, true))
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
      version: "0.5.0",
      onCheckUpdate,
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }, true))
    panel.toggle(true)
    const shadow = panel.host.shadowRoot
    expect(shadow?.querySelector(".version")?.textContent).toContain("0.5.0")
    const button = byAction(panel, "check-update") as HTMLButtonElement
    const idleLabel = button.textContent?.trim() ?? ""
    expect(idleLabel.length).toBeGreaterThan(0)

    button.click()
    button.click()
    expect(onCheckUpdate).toHaveBeenCalledTimes(1)
    expect(button.disabled).toBe(true)
    const busyLabel = button.textContent?.trim() ?? ""
    expect(busyLabel.length).toBeGreaterThan(0)
    expect(busyLabel).not.toBe(idleLabel)

    const updateResult = "当前已是最新版本 v0.5.0"
    resolveUpdate(updateResult)
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    expect(button.textContent?.trim()).toBe(idleLabel)
    expect(byTestId(panel, "update-note").textContent).toContain(updateResult)
  })

  it("检查失败时给出失败提示", async () => {
    const panel = mountSyncPanel({
      document,
      countdown: false,
      onAction: vi.fn(),
      onCheckUpdate: vi.fn(() => Promise.reject(new Error("network"))),
    })
    panels.push(panel)
    panel.update(view({ phase: "idle" }, true))
    panel.toggle(true)
    const button = byAction(panel, "check-update") as HTMLButtonElement
    button.click()
    const busyNote = byTestId(panel, "update-note").textContent?.trim() ?? ""
    expect(busyNote.length).toBeGreaterThan(0)
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    const note = byTestId(panel, "update-note").textContent?.trim() ?? ""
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
      const lastSync = byTestId(panel, "last-sync")
      const syncedAt = now - 5 * 60_000
      panel.update({
        ...view({ phase: "idle" }, true),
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

      panel.update({ ...view({ phase: "idle" }, true), lastSuccessAt: undefined })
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
    panel.update(view({ phase: "idle" }, true))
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
})
