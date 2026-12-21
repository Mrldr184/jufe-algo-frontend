/**
 * 油猴脚本会话终态自愈 / 授权失效清理（index.ts + protocol.ts + sync.ts 运行时接线）：
 * - 旧 request_id 重放得到 DONE / TERMINATED（session_token 为空）：清旧 id，用新 id 同一轮重试一次；
 * - 重试仍终态：最多两次创建，停住并显示错误；
 * - 401/unauthorized：清持久 request_id，不复用死会话；
 * - ACTIVE 重放：保留旧 id 从服务端 expected_page 续传。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { webcrypto } from "node:crypto"
import { utcDayKey } from "../../../packages/userscript/src/autosync"
import { tokenStorageKey } from "../../../packages/userscript/src/gm"
import {
  PluginApiError,
  createPluginClient,
  type PluginSyncSession,
} from "../../../packages/userscript/src/protocol"

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true })
}

const API_ORIGIN = "https://userscript.test"
const PLATFORM = "LUOGU"
const HOSTNAME = "www.luogu.com.cn"
const OLD_REQUEST_ID = "oldrequestid0000000000000000000001"
const UID = "123456"
const NOW_ISO = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()

const luoguHtml = (ids: number[], count = ids.length, perPage = 20) => {
  const context = {
    currentUser: { uid: Number(UID) },
    currentData: {
      records: {
        result: ids.map((id) => ({
          id,
          submitTime: 1765000000 + id,
          status: 12,
          language: 28,
          problem: { pid: "P" + id, title: "Problem " + id },
          user: { uid: Number(UID) },
        })),
        perPage,
        count,
      },
    },
  }
  return (
    '<script>window._feInjection = JSON.parse(decodeURIComponent("' +
    encodeURIComponent(JSON.stringify(context)) +
    '"))</script>'
  )
}

const fakeDocument = (html: string, cookie = "_uid=" + UID) => {
  const listeners = new Map<string, Set<() => void>>()
  return {
    hidden: false,
    cookie,
    documentElement: { outerHTML: html },
    addEventListener(type: string, listener: () => void) {
      const set = listeners.get(type) ?? new Set<() => void>()
      set.add(listener)
      listeners.set(type, set)
    },
    removeEventListener(type: string, listener: () => void) {
      listeners.get(type)?.delete(listener)
    },
  }
}

const jsonResponse = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  })

const sessionBody = (overrides: Partial<PluginSyncSession> = {}): PluginSyncSession => ({
  session_id: "session-1",
  session_token: "session-token-1",
  expected_page: 1,
  page_delay_seconds: 0,
  expires_at: "2099-01-01T00:00:00Z",
  limits: { max_pages: 500, max_records: 10000, per_page: 20 },
  ...overrides,
})

interface ApiRequest {
  method: string
  path: string
  headers: Record<string, string>
  body: Record<string, unknown> | undefined
}

const createHarness = async (options: {
  oldRequestId?: string
  api: (request: ApiRequest, callIndex: number) => Response | Promise<Response>
  oj?: (url: URL) => Response | Promise<Response>
}) => {
  ;(globalThis as Record<string, unknown>).__JUFE_API_ORIGIN__ = API_ORIGIN
  ;(globalThis as Record<string, unknown>).__JUFE_USERSCRIPT_VERSION__ = "0.4.3-test"
  const { STORAGE_KEYS, startUserscript } = await import("../../../packages/userscript/src/index")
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
  const suffix = "." + API_ORIGIN + "." + PLATFORM
  memory[tokenStorageKey(API_ORIGIN, PLATFORM)] = {
    token: "device-token",
    expiresAt: NOW_ISO,
    platform: PLATFORM,
    scope: "oj.sync",
    savedAt: Date.now(),
  }
  const requestIdKey = STORAGE_KEYS.requestId + suffix
  if (options.oldRequestId !== undefined) memory[requestIdKey] = options.oldRequestId
  // 自动同步按当日 24 次上限停住：测试只手动触发 startSync，避免启动时自动发请求。
  memory[STORAGE_KEYS.autoSyncThrottle + suffix] = {
    day: utcDayKey(Date.now()),
    count: 24,
    lastAttemptAt: Date.now() - 60 * 60 * 1000,
  }
  const calls = {
    creates: [] as ApiRequest[],
    pages: [] as ApiRequest[],
    statuses: 0,
  }
  let apiCallIndex = 0
  const fetchMock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
    if (url.startsWith(API_ORIGIN + "/api/plugin/")) {
      const parsed = new URL(url)
      const headers = (init?.headers ?? {}) as Record<string, string>
      const request: ApiRequest = {
        method: (init?.method ?? "GET").toUpperCase(),
        path: parsed.pathname,
        headers,
        body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
      }
      if (request.method === "POST" && request.path === "/api/plugin/sync-sessions") {
        calls.creates.push(request)
      }
      if (request.method === "POST" && request.path.endsWith("/pages")) {
        calls.pages.push(request)
      }
      if (request.method === "GET" && request.path.startsWith("/api/plugin/sync-sessions/")) {
        calls.statuses += 1
      }
      apiCallIndex += 1
      return options.api(request, apiCallIndex)
    }
    if (url.startsWith("https://www.luogu.com.cn/")) {
      if (options.oj) return options.oj(new URL(url))
      return new Response(luoguHtml([101, 102]), { status: 200 })
    }
    throw new Error("unexpected fetch: " + url)
  })
  vi.stubGlobal("fetch", fetchMock)
  const panel = {
    update() {},
    isOpen: () => false,
    toggle() {},
    destroy() {},
  }
  const document = fakeDocument(luoguHtml([101, 102]))
  const runtime = await startUserscript({
    document: document as never,
    location: { hostname: HOSTNAME, origin: "https://" + HOSTNAME } as never,
    gm,
    mountPanel: () => panel as never,
  })
  if (!runtime) throw new Error("runtime not started")
  return { runtime, memory, requestIdKey, calls, fetchMock }
}

let activeRuntime: { dispose(): void } | null = null
afterEach(() => {
  activeRuntime?.dispose()
  activeRuntime = null
  vi.unstubAllGlobals()
})

const okReceipt = (request: ApiRequest) => {
  const body = request.body ?? {}
  const records = Array.isArray(body.records) ? body.records : []
  return jsonResponse(200, {
    page: body.page,
    accepted: records.length,
    duplicated: false,
    completed: true,
    next_expected_page: Number(body.page) + 1,
  })
}

const okFinalState = () =>
  jsonResponse(200, {
    session_id: "session-new",
    platform: PLATFORM,
    status: "DONE",
    pages_received: 1,
    records_received: 2,
    expected_page: 2,
    completed: true,
    expires_at: "2099-01-01T00:00:00Z",
    last_error: null,
  })

describe("会话终态自愈（index.ts / sync.ts / protocol.ts）", () => {
  it.each(["DONE", "TERMINATED"] as const)(
    "重放 %s（session_token 为空）：清旧 request_id，用新 id 重开成功",
    async (endedStatus) => {
      const harness = await createHarness({
        oldRequestId: OLD_REQUEST_ID,
        api: (request) => {
          if (request.path === "/api/plugin/sync-sessions" && request.method === "POST") {
            const requestId = String(request.body?.request_id ?? "")
            if (requestId === OLD_REQUEST_ID) {
              // 终态重放：token 为空且不续期；客户端不得拿它提交页。
              return jsonResponse(200, sessionBody({ status: endedStatus, session_token: "" }))
            }
            return jsonResponse(
              201,
              sessionBody({
                status: "ACTIVE",
                session_id: "session-new",
                session_token: "token-new",
              }),
            )
          }
          if (request.path === "/api/plugin/sync-sessions/session-new/pages") {
            expect(request.headers["X-Plugin-Session-Token"]).toBe("token-new")
            return okReceipt(request)
          }
          if (
            request.path === "/api/plugin/sync-sessions/session-new" &&
            request.method === "GET"
          ) {
            return okFinalState()
          }
          throw new Error("unexpected API " + request.method + " " + request.path)
        },
      })
      activeRuntime = harness.runtime
      await harness.runtime.startSync()

      expect(harness.calls.creates).toHaveLength(2)
      expect(harness.calls.creates[0]?.body?.request_id).toBe(OLD_REQUEST_ID)
      const newId = String(harness.calls.creates[1]?.body?.request_id ?? "")
      expect(newId).not.toBe(OLD_REQUEST_ID)
      expect(newId.length).toBeGreaterThanOrEqual(8)
      expect(harness.calls.pages).toHaveLength(1)
      expect(harness.calls.pages[0]?.headers["X-Plugin-Session-Token"]).toBe("token-new")
      expect(harness.runtime.progress().phase).toBe("completed")
      expect(harness.memory[harness.requestIdKey]).toBeUndefined()
    },
  )

  it("首次终态重试后仍终态：同一轮最多重试一次，不提交页且清掉已死 id", async () => {
    const harness = await createHarness({
      oldRequestId: OLD_REQUEST_ID,
      api: (request) => {
        if (request.path === "/api/plugin/sync-sessions" && request.method === "POST") {
          return jsonResponse(200, sessionBody({ status: "TERMINATED", session_token: "" }))
        }
        throw new Error("unexpected API " + request.method + " " + request.path)
      },
    })
    activeRuntime = harness.runtime
    await harness.runtime.startSync()

    expect(harness.calls.creates).toHaveLength(2)
    expect(String(harness.calls.creates[1]?.body?.request_id)).not.toBe(OLD_REQUEST_ID)
    expect(harness.calls.pages).toHaveLength(0)
    expect(harness.runtime.progress().phase).toBe("error")
    expect(harness.memory[harness.requestIdKey]).toBeUndefined()
  })

  it("401 unauthorized：不重试、不提交页，清掉持久 request_id（下一轮用新 id）", async () => {
    const harness = await createHarness({
      oldRequestId: OLD_REQUEST_ID,
      api: (request) => {
        if (request.path === "/api/plugin/sync-sessions" && request.method === "POST") {
          return jsonResponse(401, {
            code: "UNAUTHENTICATED",
            detail: "插件凭据无效或已撤销，请回网页重新授权。",
          })
        }
        throw new Error("unexpected API " + request.method + " " + request.path)
      },
    })
    activeRuntime = harness.runtime
    await harness.runtime.startSync()

    expect(harness.calls.creates).toHaveLength(1)
    expect(harness.calls.pages).toHaveLength(0)
    expect(harness.runtime.progress().phase).toBe("error")
    expect(harness.runtime.progress().message).toContain("再点一次同步")
    expect(harness.runtime.progress().message).toContain("重新授权")
    expect(harness.memory[harness.requestIdKey]).toBeUndefined()
  })

  it("活跃重放（status=ACTIVE）：保留旧 id、不重建会话，从服务端 expected_page 续传", async () => {
    const harness = await createHarness({
      oldRequestId: OLD_REQUEST_ID,
      api: (request) => {
        if (request.path === "/api/plugin/sync-sessions" && request.method === "POST") {
          return jsonResponse(200, sessionBody({ status: "ACTIVE", expected_page: 1 }))
        }
        if (request.path === "/api/plugin/sync-sessions/session-1/pages") {
          expect(request.headers["X-Plugin-Session-Token"]).toBe("session-token-1")
          return okReceipt(request)
        }
        if (request.path === "/api/plugin/sync-sessions/session-1" && request.method === "GET") {
          return okFinalState()
        }
        throw new Error("unexpected API " + request.method + " " + request.path)
      },
    })
    activeRuntime = harness.runtime
    await harness.runtime.startSync()

    expect(harness.calls.creates).toHaveLength(1)
    expect(harness.calls.creates[0]?.body?.request_id).toBe(OLD_REQUEST_ID)
    expect(harness.calls.pages).toHaveLength(1)
    expect(harness.calls.pages[0]?.body?.page).toBe(1)
    expect(harness.runtime.progress().phase).toBe("completed")
    expect(harness.memory[harness.requestIdKey]).toBeUndefined()
  })

  it("旧后端响应不带 status：按 ACTIVE 兼容处理，不误判终态", async () => {
    const harness = await createHarness({
      oldRequestId: OLD_REQUEST_ID,
      api: (request) => {
        if (request.path === "/api/plugin/sync-sessions" && request.method === "POST") {
          return jsonResponse(200, sessionBody())
        }
        if (request.path === "/api/plugin/sync-sessions/session-1/pages") {
          return okReceipt(request)
        }
        if (request.path === "/api/plugin/sync-sessions/session-1" && request.method === "GET") {
          return okFinalState()
        }
        throw new Error("unexpected API " + request.method + " " + request.path)
      },
    })
    activeRuntime = harness.runtime
    await harness.runtime.startSync()

    expect(harness.calls.creates).toHaveLength(1)
    expect(harness.calls.creates[0]?.body?.request_id).toBe(OLD_REQUEST_ID)
    expect(harness.calls.pages).toHaveLength(1)
    expect(harness.runtime.progress().phase).toBe("completed")
  })
})

describe("protocol：PluginSyncSession.status 解析", () => {
  it("终态允许空 session_token；ACTIVE/旧响应缺 token 仍报协议错误", async () => {
    const clientWith = (body: unknown) =>
      createPluginClient({
        baseUrl: API_ORIGIN,
        clientVersion: "0.4.3-test",
        fetchImpl: async () => jsonResponse(200, body),
      })
    const input = {
      token: "device-token",
      platform: PLATFORM as const,
      requestId: OLD_REQUEST_ID,
      perPage: 20,
      remoteCount: 2,
    }
    const ended = await clientWith(
      sessionBody({ status: "DONE", session_token: "" }),
    ).createSyncSession(input)
    expect(ended.session.status).toBe("DONE")
    expect(ended.session.session_token).toBe("")
    const terminated = await clientWith(
      sessionBody({ status: "TERMINATED", session_token: "" }),
    ).createSyncSession(input)
    expect(terminated.session.status).toBe("TERMINATED")
    const active = await clientWith(sessionBody({ status: "ACTIVE" })).createSyncSession(input)
    expect(active.session.status).toBe("ACTIVE")
    const legacy = await clientWith(sessionBody()).createSyncSession(input)
    expect(legacy.session.status).toBeUndefined()

    for (const bad of [
      sessionBody({ status: "ACTIVE", session_token: "" }),
      { ...sessionBody(), status: undefined, session_token: "" },
    ]) {
      const error = await clientWith(bad)
        .createSyncSession(input)
        .catch((value: unknown) => value)
      expect(error).toBeInstanceOf(PluginApiError)
      expect((error as PluginApiError).kind).toBe("protocol")
    }
  })
})
