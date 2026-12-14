/**
 * 自动同步的运行时接线（index.ts）：当日达上限时，面板要能看见「为什么停了」。
 *
 * 这里不连后端、不真同步：只种一个「已授权 + 今天已自动 24 次」的本地状态，
 * 启动脚本后检查它推给面板的视图里带了暂停原因，且没有发起同步。
 */
import { describe, expect, it } from "vitest"
import { utcDayKey } from "../../../packages/userscript/src/autosync"

const PLATFORM = "LUOGU"
const HOSTNAME = "www.luogu.com.cn"

type PanelView = { progress: { phase: string }; autoSyncNotice?: string }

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

const seedSession = async (count: number, lastSuccessAgoMinutes: number) => {
  // index.ts 的 config 常量由 build.mjs 注入；单测里给同样的全局值。
  const apiOrigin = "https://userscript.test"
  ;(globalThis as Record<string, unknown>).__JUFE_API_ORIGIN__ = apiOrigin
  ;(globalThis as Record<string, unknown>).__JUFE_USERSCRIPT_VERSION__ = "0.4.1-test"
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
  const { createKeyValueStore, createTokenStore } =
    await import("../../../packages/userscript/src/gm")
  const store = createKeyValueStore(gm)
  createTokenStore(store, apiOrigin).save(PLATFORM, {
    token: "device-token",
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    platform: PLATFORM,
    savedAt: Date.now(),
  })
  const { STORAGE_KEYS } = await import("../../../packages/userscript/src/index")
  const suffix = "." + apiOrigin + "." + PLATFORM
  store.set(STORAGE_KEYS.lastSuccessAt + suffix, Date.now() - lastSuccessAgoMinutes * 60 * 1000)
  store.set(STORAGE_KEYS.autoSyncThrottle + suffix, {
    day: utcDayKey(Date.now()),
    count,
    lastAttemptAt: Date.now() - 60 * 60 * 1000,
  })
  return { gm, apiOrigin }
}

const start = async (count: number, lastSuccessAgoMinutes = 60) => {
  const { gm, apiOrigin } = await seedSession(count, lastSuccessAgoMinutes)
  const { startUserscript } = await import("../../../packages/userscript/src/index")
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
  return { runtime, view, updates, document, apiOrigin }
}

describe("自动同步的运行时接线", () => {
  it("当日已达 24 次：面板视图带暂停原因，且不发起同步", async () => {
    const { runtime, view, document } = await start(24)
    expect(view.progress.phase).toBe("idle")
    expect(view.autoSyncNotice).toContain("24")
    expect(view.autoSyncNotice).toContain("明天")
    runtime?.dispose()
    expect(document.listenersOf("visibilitychange")).toBe(0)
  })

  it("没到日限但也没到间隔：面板没有暂停原因，也不发请求", async () => {
    // 距上次成功才 10 分钟：决策是 not-due，不触发同步（测试不碰网络）。
    const { runtime, view } = await start(3, 10)
    expect(view.autoSyncNotice).toBe("")
    expect(view.progress.phase).toBe("idle")
    runtime?.dispose()
  })
})
