/**
 * 自动同步的运行时接线（index.ts）：
 * - 未连接（无本机 token）不自动同步、面板未授权；
 * - 旧 token 的 expiresAt 过期或缺失仍算已连接（设备授权永久）；
 * - 当日达上限时面板能看见「为什么停了」，且不发起同步；未到间隔同样不发请求。
 *
 * 这里不连后端、不真同步：只种本地状态，启动脚本后检查推给面板的视图。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { autoSyncPausedNotice, utcDayKey } from "../src/autosync"

const PLATFORM = "LUOGU"
const HOSTNAME = "www.luogu.com.cn"

type PanelView = { progress: { phase: string }; authorized: boolean; autoSyncNotice?: string }

afterEach(() => {
  vi.unstubAllGlobals()
})

const fakeDocument = () => {
  const listeners = new Map<string, Set<() => void>>()
  return {
    hidden: false,
    cookie: "",
    documentElement: { outerHTML: "" },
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
}

const seedSession = async (
  count: number,
  lastSuccessAgoMinutes: number,
  options: { withToken?: boolean; tokenExpiresAt?: string } = {},
) => {
  // index.ts 的 config 常量由 build.mjs 注入；单测里给同样的全局值。
  const apiOrigin = "https://userscript.test"
  ;(globalThis as Record<string, unknown>).__JUFE_API_ORIGIN__ = apiOrigin
  ;(globalThis as Record<string, unknown>).__JUFE_USERSCRIPT_VERSION__ = "0.5.0-test"
  const memory: Record<string, unknown> = {}
  const gm = {
    getValue: (key: string) => memory[key],
    setValue: (key: string, value: unknown) => {
      memory[key] = value
    },
    deleteValue: (key: string) => {
      delete memory[key]
    },
  }
  const { createKeyValueStore, createTokenStore } = await import("../src/gm")
  const store = createKeyValueStore(gm)
  if (options.withToken !== false) {
    createTokenStore(store, apiOrigin).save(PLATFORM, {
      token: "device-token",
      platform: PLATFORM,
      savedAt: Date.now(),
      ...(options.tokenExpiresAt ? { expiresAt: options.tokenExpiresAt } : {}),
    })
  }
  const { STORAGE_KEYS } = await import("../src/index")
  const suffix = "." + apiOrigin + "." + PLATFORM
  store.set(STORAGE_KEYS.lastSuccessAt + suffix, Date.now() - lastSuccessAgoMinutes * 60 * 1000)
  store.set(STORAGE_KEYS.autoSyncThrottle + suffix, {
    day: utcDayKey(Date.now()),
    count,
    lastAttemptAt: Date.now() - 60 * 60 * 1000,
  })
  return { gm, apiOrigin, memory }
}

const start = async (
  count: number,
  lastSuccessAgoMinutes = 60,
  options: { withToken?: boolean; tokenExpiresAt?: string } = {},
) => {
  const { gm, apiOrigin, memory } = await seedSession(count, lastSuccessAgoMinutes, options)
  const { startUserscript } = await import("../src/index")
  const updates: PanelView[] = []
  const panel = {
    update(view: PanelView) {
      updates.push(view)
    },
    isOpen: () => false,
    toggle: () => {},
    destroy: () => {},
  }
  const document = fakeDocument()
  const runtime = await startUserscript({
    document: document as never,
    location: { hostname: HOSTNAME, origin: "https://" + HOSTNAME } as never,
    gm,
    mountPanel: () => panel as never,
  })
  expect(runtime).not.toBeNull()
  const view = updates[updates.length - 1]
  return { runtime, view, updates, document, apiOrigin, memory }
}

describe("自动同步的运行时接线", () => {
  it("未连接（无本机 token）：不自动同步、不发请求，面板视图未授权", async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error("unexpected fetch")))
    vi.stubGlobal("fetch", fetchMock)
    const { runtime, view, document } = await start(0, 120, { withToken: false })
    expect(view.progress.phase).toBe("idle")
    expect(view.authorized).toBe(false)
    expect(fetchMock).not.toHaveBeenCalled()
    runtime?.dispose()
    expect(document.listenersOf("visibilitychange")).toBe(0)
  })

  it("当日已达 24 次：面板视图带暂停原因，且不发起同步", async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error("unexpected fetch")))
    vi.stubGlobal("fetch", fetchMock)
    const { runtime, view, document } = await start(24)
    expect(view.authorized).toBe(true)
    expect(view.progress.phase).toBe("idle")
    expect(view.autoSyncNotice).toBe(autoSyncPausedNotice("daily-limit"))
    expect(view.autoSyncNotice).toContain("24")
    expect(fetchMock).not.toHaveBeenCalled()
    runtime?.dispose()
    expect(document.listenersOf("visibilitychange")).toBe(0)
  })

  it("没到日限但也没到间隔：面板没有暂停原因，也不发请求", async () => {
    // 距上次成功才 10 分钟：决策是 not-due，不触发同步（测试不碰网络）。
    const fetchMock = vi.fn(() => Promise.reject(new Error("unexpected fetch")))
    vi.stubGlobal("fetch", fetchMock)
    const { runtime, view } = await start(3, 10)
    expect(view.authorized).toBe(true)
    expect(view.autoSyncNotice).toBe("")
    expect(view.progress.phase).toBe("idle")
    expect(fetchMock).not.toHaveBeenCalled()
    runtime?.dispose()
  })

  it("旧 token 的 expiresAt 已过期/缺失仍算已连接（自动同步闸门照常生效）", async () => {
    const fetchMock = vi.fn(() => Promise.reject(new Error("unexpected fetch")))
    vi.stubGlobal("fetch", fetchMock)
    for (const expiresAt of ["2020-01-01T00:00:00Z", undefined]) {
      const { runtime, view } = await start(24, 60, { tokenExpiresAt: expiresAt })
      expect(view.authorized).toBe(true)
      expect(view.autoSyncNotice).toBe(autoSyncPausedNotice("daily-limit"))
      runtime?.dispose()
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
