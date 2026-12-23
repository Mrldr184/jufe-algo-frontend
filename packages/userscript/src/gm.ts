// =============================================================================
// packages/userscript/src/gm.ts — Tampermonkey 适配层（可测端口 + 真实实现）
//
// 三件事：
//   1. GM_getValue/GM_setValue/GM_deleteValue → KeyValueStore（缺失时降级内存，**绝不用 localStorage**）
//   2. GM_xmlhttpRequest → protocol 需要的 fetchImpl（anonymous:true，不带 Cookie）
//   3. device token 持久化：按 apiOrigin + platform 分键（不同站点/平台的授权互不覆盖）
//
// 设计：所有能力都通过窄接口注入，单测用内存实现，不需要 Tampermonkey。
// =============================================================================

import { PLUGIN_PLATFORMS, type PluginPlatform } from "../../oj-protocol/src"
import type { PluginFetch } from "./protocol"

/** 键值存储端口（Tampermonkey 下由 GM_* 实现；测试用内存实现）。 */
export interface KeyValueStore {
  get(key: string): unknown
  set(key: string, value: unknown): void
  remove(key: string): void
  /** 存储是否真的落盘（false = 内存降级，关闭页面即丢失） */
  readonly persistent: boolean
}

/** Tampermonkey 暴露的同步存储函数（只取本脚本用到的三个）。 */
export interface GmStorageGlobals {
  getValue?: (key: string, defaultValue?: unknown) => unknown
  setValue?: (key: string, value: unknown) => void
  deleteValue?: (key: string) => void
}

/** GM_xmlhttpRequest 的响应（只取本脚本用到的字段）。 */
export interface GmHttpResponse {
  status: number
  statusText?: string
  responseText?: string
  responseHeaders?: string
}

export interface GmHttpRequestOptions {
  method: string
  url: string
  headers: Record<string, string>
  data?: string
  timeout: number
  /** true = 不携带任何 Cookie（/api/plugin/* 是公开接口，《数据从哪里来》） */
  anonymous: boolean
  onload: (response: GmHttpResponse) => void
  onerror: (response?: unknown) => void
  ontimeout: () => void
  onabort?: () => void
}

export interface GmHttpHandle {
  abort?: () => void
}

export type GmXmlHttpRequest = (options: GmHttpRequestOptions) => GmHttpHandle | undefined

/** GM_* 能力集合（测试可注入子集）。 */
export interface GmGlobals extends GmStorageGlobals {
  xmlHttpRequest?: GmXmlHttpRequest
}

/**
 * 从全局对象解析 GM_*（Tampermonkey 把 @grant 的函数挂在 window 上）。
 * 用宽松的 Record 读取，便于在 Node 测试里直接传空对象。
 */
export function resolveGmGlobals(scope: unknown = globalThis): GmGlobals {
  const candidate = (scope ?? {}) as Record<string, unknown>
  const globals: GmGlobals = {}
  if (typeof candidate.GM_getValue === "function") {
    globals.getValue = candidate.GM_getValue as GmStorageGlobals["getValue"]
  }
  if (typeof candidate.GM_setValue === "function") {
    globals.setValue = candidate.GM_setValue as GmStorageGlobals["setValue"]
  }
  if (typeof candidate.GM_deleteValue === "function") {
    globals.deleteValue = candidate.GM_deleteValue as GmStorageGlobals["deleteValue"]
  }
  if (typeof candidate.GM_xmlhttpRequest === "function") {
    globals.xmlHttpRequest = candidate.GM_xmlhttpRequest as GmXmlHttpRequest
  }
  return globals
}

/** 内存实现（降级 + 单测）。 */
export function createMemoryStore(initial?: Record<string, unknown>): KeyValueStore {
  const map = new Map<string, unknown>(Object.entries(initial ?? {}))
  return {
    persistent: false,
    get: (key) => map.get(key),
    set: (key, value) => {
      map.set(key, value)
    },
    remove: (key) => {
      map.delete(key)
    },
  }
}

/** GM_* 实现；三个函数缺任意一个就整体降级为内存（并标记 persistent=false）。 */
export function createKeyValueStore(gm: GmStorageGlobals): KeyValueStore {
  if (!gm.getValue || !gm.setValue || !gm.deleteValue) return createMemoryStore()
  return {
    persistent: true,
    get: (key) => {
      try {
        return gm.getValue?.(key, undefined)
      } catch {
        return undefined
      }
    },
    set: (key, value) => {
      try {
        gm.setValue?.(key, value)
      } catch {
        /* GM 写入失败（配额/权限）：不影响本次会话 */
      }
    },
    remove: (key) => {
      try {
        gm.deleteValue?.(key)
      } catch {
        /* 同上 */
      }
    },
  }
}

/** device token 的持久化形状（明文只在这里出现；服务端只存 SHA-256）。 */
export interface StoredDeviceToken {
  token: string
  /** ISO date-time（服务端签发，90 天）。 */
  expiresAt: string
  platform: PluginPlatform
  scope?: string
  /** 本地保存时间（毫秒），用于排障与「最近连接」展示。 */
  savedAt: number
}

export interface TokenStore {
  load(platform: PluginPlatform): StoredDeviceToken | null
  save(platform: PluginPlatform, token: StoredDeviceToken): void
  clear(platform: PluginPlatform): void
  /** 清掉当前 apiOrigin 下所有平台的 token。 */
  clearAll(): void
}

/** token 键：jufe-algo.token.<apiOrigin>.<platform>（按站点 + 平台隔离）。 */
export function tokenStorageKey(apiOrigin: string, platform: PluginPlatform): string {
  return "jufe-algo.token." + normalizeOriginKey(apiOrigin) + "." + platform
}

function normalizeOriginKey(apiOrigin: string): string {
  return apiOrigin.trim().replace(/\/+$/, "")
}

/** token 是否已过期（无法解析 expiresAt 时按已过期处理，避免拿坏 token 反复 401）。 */
export function isTokenExpired(token: StoredDeviceToken, now: number = Date.now()): boolean {
  const expiresAt = Date.parse(token.expiresAt)
  if (!Number.isFinite(expiresAt)) return true
  return expiresAt <= now
}

/** 从存储读 token：兼容对象与 JSON 字符串两种写法，坏数据一律当没有。 */
function readStoredToken(raw: unknown, platform: PluginPlatform): StoredDeviceToken | null {
  let value: unknown = raw
  if (typeof raw === "string") {
    try {
      value = JSON.parse(raw)
    } catch {
      return null
    }
  }
  if (!value || typeof value !== "object") return null
  const record = value as Record<string, unknown>
  const token = typeof record.token === "string" ? record.token : ""
  const expiresAt = typeof record.expiresAt === "string" ? record.expiresAt : ""
  if (!token || !expiresAt) return null
  return {
    token,
    expiresAt,
    platform,
    scope: typeof record.scope === "string" ? record.scope : undefined,
    savedAt: typeof record.savedAt === "number" ? record.savedAt : 0,
  }
}

/** 按 apiOrigin + platform 持久化 device token（**不碰 localStorage**）。 */
export function createTokenStore(store: KeyValueStore, apiOrigin: string): TokenStore {
  const key = (platform: PluginPlatform): string => tokenStorageKey(apiOrigin, platform)
  return {
    load: (platform) => readStoredToken(store.get(key(platform)), platform),
    save: (platform, token) => store.set(key(platform), token),
    clear: (platform) => store.remove(key(platform)),
    clearAll: () => {
      // 每个平台各自一个键：清理全部时逐个删除，不能漏掉 ATCODER，也不动无关键。
      for (const platform of PLUGIN_PLATFORMS) store.remove(key(platform))
    },
  }
}

/** 解析 GM 返回的响应头字符串（每行 Name: value）为小写键表。 */
export function parseResponseHeaders(raw: string | undefined): Record<string, string> {
  const headers: Record<string, string> = {}
  if (!raw) return headers
  for (const line of raw.split(/\r?\n/)) {
    const index = line.indexOf(":")
    if (index <= 0) continue
    const name = line.slice(0, index).trim().toLowerCase()
    const value = line.slice(index + 1).trim()
    if (name) headers[name] = value
  }
  return headers
}

function abortError(message = "请求已取消"): Error {
  const error = new Error(message)
  error.name = "AbortError"
  return error
}

/** 把 RequestInit.headers 归一成小写键对象（protocol 只传 Record）。 */
function normalizeRequestHeaders(headers: HeadersInit | undefined): Record<string, string> {
  if (!headers) return {}
  if (typeof Headers !== "undefined" && headers instanceof Headers) {
    const record: Record<string, string> = {}
    headers.forEach((value, name) => {
      record[name.toLowerCase()] = value
    })
    return record
  }
  if (Array.isArray(headers)) {
    const record: Record<string, string> = {}
    for (const [name, value] of headers) record[String(name).toLowerCase()] = String(value)
    return record
  }
  const record: Record<string, string> = {}
  for (const [name, value] of Object.entries(headers as Record<string, string>)) {
    record[name.toLowerCase()] = String(value)
  }
  return record
}

/** 用最小对象冒充 Response：protocol 只用 status / headers.get / text()。 */
function toFetchResponse(response: GmHttpResponse): Response {
  const headers = parseResponseHeaders(response.responseHeaders)
  const text = typeof response.responseText === "string" ? response.responseText : ""
  return {
    ok: response.status >= 200 && response.status < 300,
    status: response.status,
    statusText: response.statusText ?? "",
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? null,
    },
    text: async () => text,
    json: async () => JSON.parse(text),
  } as unknown as Response
}

/**
 * GM_xmlhttpRequest → fetch 形态。
 *
 * - anonymous: true：**不携带 Cookie**（《数据从哪里来》：/api/plugin/* 公开接口不读 Cookie）。
 * - signal.abort() → 调用 GM 句柄的 abort()，并抛 AbortError（protocol 映射为取消/超时文案）。
 * - 超时用 GM 自己的 timeout（毫秒），与 fetch 的 AbortSignal 双保险。
 * - 只要满足 protocol 的 PluginFetch 形状；GM 环境没有标准 Response 也没关系。
 */
export function createGmFetch(
  xmlHttpRequest: GmXmlHttpRequest,
  defaultTimeoutMs = 15_000,
): PluginFetch {
  return (url, init) =>
    new Promise<Response>((resolve, reject) => {
      const signal = init.signal
      if (signal?.aborted) {
        reject(abortError())
        return
      }
      const headers = normalizeRequestHeaders(init.headers)
      let settled = false
      let handle: GmHttpHandle | undefined
      const onAbort = (): void => {
        handle?.abort?.()
        finish(() => reject(abortError()))
      }
      const finish = (fn: () => void): void => {
        if (settled) return
        settled = true
        signal?.removeEventListener("abort", onAbort)
        fn()
      }
      signal?.addEventListener("abort", onAbort, { once: true })

      try {
        handle = xmlHttpRequest({
          method: (init.method ?? "GET").toUpperCase(),
          url,
          headers,
          data: typeof init.body === "string" ? init.body : undefined,
          timeout: defaultTimeoutMs,
          anonymous: true,
          onload: (response) => finish(() => resolve(toFetchResponse(response))),
          onerror: () =>
            finish(() => reject(new Error("GM_xmlhttpRequest 网络错误（无法连接服务器）"))),
          ontimeout: () => finish(() => reject(abortError("请求超时"))),
          onabort: () => finish(() => reject(abortError())),
        })
      } catch (error) {
        finish(() => reject(error))
      }
    })
}

/**
 * 选出真正的 fetch 实现：
 *   1. 显式注入 > 2. GM_xmlhttpRequest 适配 > 3. 全局 fetch（降级）。
 * 三者都没有时抛错，由调用方提示「当前环境不能联网」。
 */
export function resolveFetchImpl(gm: GmGlobals, fallbackTimeoutMs = 15_000): PluginFetch {
  if (gm.xmlHttpRequest) return createGmFetch(gm.xmlHttpRequest, fallbackTimeoutMs)
  const globalFetch = (globalThis as { fetch?: PluginFetch }).fetch
  if (typeof globalFetch === "function") return globalFetch.bind(globalThis) as PluginFetch
  throw new Error("当前环境没有可用的网络能力（既没有 GM_xmlhttpRequest 也没有 fetch）")
}
