// =============================================================================
// packages/userscript/src/index.ts — 油猴脚本入口（装配 + 触发）
//
// 职责：按 hostname 识别平台 → 装配 GM 适配 / 协议客户端 / 授权 / 同步状态机 / 面板 /
//       自动同步调度；把面板动作、授权页 message、页面生命周期接到对应状态机，并负责
//       会话失效自愈（清 request_id 自动重开一次）与授权失效清本机 token。
// 不负责：HTTP 细节（protocol.ts）、授权/同步状态机本身（auth.ts / sync.ts）、页面解析（ojpages.ts）、
//       文案（copy.ts）、面板渲染（ui.ts）。
// 依赖：config.ts（构建注入）、gm/auth/ojpages/protocol/autosync/sync/ui/update/copy。
// 约束：
//   · /api/plugin/* 不读 Cookie：统一 GM_xmlhttpRequest(anonymous:true)；OJ 页面抓取才带登录态；
//   · device token 只存 GM 存储（按 apiOrigin + 平台分键），会话 token 只在内存；
//   · claim_code / plugin_code / verifier 不落存储、不打日志、不进 URL；
//   · 未连接不自动同步；401 授权失效清 token + request_id，401 会话失效清 request_id 自动重开一次；
//   · 人机验证 / 登录失效 / 账号不符 / restart 或 limit 超限不自动重试。
// =============================================================================

import { PLUGIN_PLATFORMS, PLUGIN_SITE_ORIGINS } from "../../oj-protocol/src"
import { DEFAULT_API_ORIGIN, USERSCRIPT_VERSION } from "./config"
import { createAuthorizationFlow, type AuthorizationFlow } from "./auth"
import { PLATFORM_LABELS as PLATFORM_LABEL, copy } from "./copy"
import {
  createKeyValueStore,
  createTokenStore,
  resolveFetchImpl,
  resolveGmGlobals,
  type GmGlobals,
  type KeyValueStore,
  type TokenStore,
} from "./gm"
import {
  createOjPageSource,
  discoverOjAccount,
  type OjPageFetcher,
  type OjPageResponse,
} from "./ojpages"
import {
  PluginApiError,
  PLUGIN_SYNC_SESSION_INVALID_CODE,
  createPluginClient,
  isAuthorizationInvalidError,
  isSessionInvalidError,
  type PluginClient,
  type PluginPlatform,
} from "./protocol"
import {
  AUTO_SYNC_TICK_MS,
  autoSyncPausedNotice,
  createAutoSyncScheduler,
  decideAutoSync,
  parseThrottleState,
  recordAutoSyncAttempt,
  resolveAutoSyncMinutes,
  type AutoSyncEventTarget,
  type AutoSyncThrottleState,
} from "./autosync"
import {
  SyncRunError,
  createInitialProgress,
  describeSyncError,
  runSync,
  type SyncContinuation,
  type SyncProgress,
} from "./sync"
import { mountSyncPanel, type SyncPanelHandle } from "./ui"
import { checkUserscriptUpdate } from "./update"

export * from "./protocol"
export { DEFAULT_API_ORIGIN, USERSCRIPT_VERSION }

/** GM 存储键（都带 jufe-algo. 前缀；不含任何凭据）。 */
export const STORAGE_KEYS = {
  /** API 基址覆盖（部署迁移用；默认用构建注入值）。 */
  apiOrigin: "jufe-algo.api-origin",
  /** 自动同步间隔（分钟，0=关闭）。 */
  autoSyncMinutes: "jufe-algo.auto-sync-minutes",
  /** 旧版自动同步间隔（小时，0=关闭）：只读，读到就换算成分钟并迁移。 */
  autoSyncHours: "jufe-algo.auto-sync-hours",
  /** 自动同步节流状态（上次触发时间 + 当日次数，JSON）。 */
  autoSyncThrottle: "jufe-algo.auto-sync-throttle",
  /** 上次成功同步时间（毫秒）。 */
  lastSuccessAt: "jufe-algo.last-success-at",
  /** 同步断点 request_id（同 id 重放会恢复服务端会话）。 */
  requestId: "jufe-algo.sync-request-id",
  /** 面板位置（胶囊吸附左侧/右侧 + offsetY，JSON）。 */
  panelPosition: "jufe-algo.panel-position",
} as const

const PLATFORM_ORIGIN: Record<PluginPlatform, string> = {
  LUOGU: PLUGIN_SITE_ORIGINS.LUOGU[0]!,
  QOJ: PLUGIN_SITE_ORIGINS.QOJ[0]!,
  ATCODER: PLUGIN_SITE_ORIGINS.ATCODER[0]!,
}

/** 按 hostname 识别当前平台（来自共享协议里各平台允许的站点 origins）；其它站点返回 null。 */
export function detectPlatform(
  location: { hostname?: string } | null | undefined,
): PluginPlatform | null {
  const host = (location?.hostname ?? "").toLowerCase()
  for (const platform of PLUGIN_PLATFORMS) {
    const matched = PLUGIN_SITE_ORIGINS[platform].some(
      (origin) => new URL(origin).hostname.toLowerCase() === host,
    )
    if (matched) return platform
  }
  return null
}

/** 读取 API 基址：GM 覆盖 > 构建注入；非法覆盖直接忽略（不猜）。 */
export function resolveApiOrigin(
  store: KeyValueStore,
  fallback: string = DEFAULT_API_ORIGIN,
): string {
  const raw = store.get(STORAGE_KEYS.apiOrigin)
  if (typeof raw !== "string" || raw.trim() === "") return fallback
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return fallback
    return parsed.origin
  } catch {
    return fallback
  }
}

/** 浏览器内抓取 OJ 页面：优先同源 fetch（带 Cookie），失败再用 GM_xmlhttpRequest。 */
export function createBrowserOjFetcher(
  gm: GmGlobals,
  fetchImpl: typeof globalThis.fetch | undefined = globalThis.fetch,
): OjPageFetcher {
  const viaFetch = async (url: string): Promise<OjPageResponse> => {
    if (typeof fetchImpl !== "function") throw new Error("fetch 不可用")
    const response = await fetchImpl(url, {
      credentials: "include",
      cache: "no-store",
      headers: { Accept: "text/html,application/xhtml+xml" },
    })
    return {
      url: response.url || url,
      status: response.status,
      text: await response.text(),
    }
  }
  const viaGm = (url: string): Promise<OjPageResponse> => {
    const request = gm.xmlHttpRequest
    if (!request) return Promise.reject(new Error("GM_xmlhttpRequest 不可用"))
    return new Promise<OjPageResponse>((resolve, reject) => {
      try {
        request({
          method: "GET",
          url,
          headers: { Accept: "text/html,application/xhtml+xml" },
          timeout: 20_000,
          // OJ 页面需要登录态 Cookie；/api/plugin/* 才要求 anonymous:true。
          anonymous: false,
          onload: (response) =>
            resolve({
              url,
              status: response.status,
              text: typeof response.responseText === "string" ? response.responseText : "",
            }),
          onerror: () => reject(new Error("OJ 页面网络错误")),
          ontimeout: () => reject(new Error("OJ 页面请求超时")),
        })
      } catch (error) {
        reject(error instanceof Error ? error : new Error("OJ 页面请求失败"))
      }
    })
  }
  return async (url) => {
    try {
      return await viaFetch(url)
    } catch (error) {
      try {
        return await viaGm(url)
      } catch {
        throw error instanceof Error ? error : new Error("OJ 页面请求失败")
      }
    }
  }
}

export interface UserscriptRuntimeOptions {
  document?: Document
  location?: Location
  gm?: GmGlobals
  /** 注入面板（测试/模拟）；默认 mountSyncPanel。 */
  mountPanel?: (options: Parameters<typeof mountSyncPanel>[0]) => SyncPanelHandle
}

export interface UserscriptRuntime {
  readonly platform: PluginPlatform
  readonly apiOrigin: string
  readonly flow: AuthorizationFlow
  readonly panel: SyncPanelHandle | null
  startSync(): Promise<void>
  pause(): void
  cancel(): void
  forget(): void
  dispose(): void
  /** 当前进度快照（测试/排障）。 */
  progress(): SyncProgress
}

/**
 * 装配并启动脚本。任何一步失败都只影响面板文案，不抛到页面控制台（避免污染 OJ 页面）。
 */
export async function startUserscript(
  input: UserscriptRuntimeOptions = {},
): Promise<UserscriptRuntime | null> {
  const document = input.document ?? globalThis.document
  const location = input.location ?? globalThis.location
  if (!document || !location) return null
  const detected = detectPlatform(location as { hostname?: string })
  if (!detected) return null
  const platform: PluginPlatform = detected

  const gm = input.gm ?? resolveGmGlobals(globalThis)
  const store = createKeyValueStore(gm)
  const apiOrigin = resolveApiOrigin(store)
  const fetchImpl = resolveFetchImpl(gm)
  const tokens: TokenStore = createTokenStore(store, apiOrigin)
  const client: PluginClient = createPluginClient({
    baseUrl: apiOrigin,
    clientVersion: USERSCRIPT_VERSION,
    fetchImpl,
  })

  let progress = createInitialProgress(platform)
  let continuation: SyncContinuation | null = null
  let running = false
  let pauseRequested = false
  let cancelled = false
  let panel: SyncPanelHandle | null = null
  let disposed = false

  const lastSuccessKey = STORAGE_KEYS.lastSuccessAt + "." + apiOrigin + "." + platform
  const requestIdKey = STORAGE_KEYS.requestId + "." + apiOrigin + "." + platform
  const throttleKey = STORAGE_KEYS.autoSyncThrottle + "." + apiOrigin + "." + platform
  // 间隔存「分钟」；旧版的「小时」存值（0 或 6~12）读到就换算并迁移，0 仍是关闭。
  let autoSyncMinutes = resolveAutoSyncMinutes(
    store.get(STORAGE_KEYS.autoSyncMinutes),
    store.get(STORAGE_KEYS.autoSyncHours),
  )
  if (
    typeof store.get(STORAGE_KEYS.autoSyncMinutes) !== "number" &&
    typeof store.get(STORAGE_KEYS.autoSyncHours) === "number"
  ) {
    store.set(STORAGE_KEYS.autoSyncMinutes, autoSyncMinutes)
  }

  const currentToken = (): string | null => {
    // 设备授权永久有效：有本机 token 就算已连接，是否失效由服务端 401 判定后清理。
    return tokens.load(platform)?.token ?? null
  }

  const render = (): void => {
    const stored = tokens.load(platform)
    panel?.update({
      progress,
      authorized: stored !== null,
      platformLabel: PLATFORM_LABEL[platform],
      lastSuccessAt: readLastSuccess(),
      autoSyncNotice,
    })
  }

  const ensureRequestId = (): string => {
    const existing = store.get(requestIdKey)
    if (typeof existing === "string" && existing.length >= 8 && existing.length <= 64)
      return existing
    const bytes = new Uint8Array(16)
    globalThis.crypto.getRandomValues(bytes)
    let id = ""
    for (const byte of bytes) id += byte.toString(16).padStart(2, "0")
    store.set(requestIdKey, id)
    return id
  }

  const clearRequestId = (): void => {
    store.remove(requestIdKey)
    continuation = null
  }

  const readLastSuccess = (): number | undefined => {
    const raw = store.get(lastSuccessKey)
    return typeof raw === "number" && Number.isFinite(raw) ? raw : undefined
  }

  /** 节流状态可能被手改/跨版本写坏：解析器把脏值当空，不把异常带进判定。 */
  const readThrottle = (): AutoSyncThrottleState => parseThrottleState(store.get(throttleKey))

  /** 自动同步为什么停了（面板要能看见）；空字符串=没有需要解释的。 */
  let autoSyncNotice = ""

  /**
   * 自动触发一次（所有自动入口都走这里）：未连接/关闭/正在同步/未到间隔/当日超限都不发。
   * 手动点「立即同步」不经过这里，所以手动永远可用。
   */
  const autoSyncNow = (reason: string): void => {
    if (disposed || !currentToken()) return
    const now = Date.now()
    const decision = decideAutoSync({
      minutes: autoSyncMinutes,
      now,
      lastSuccessfulSyncAt: readLastSuccess(),
      running,
      throttle: readThrottle(),
    })
    const notice = autoSyncPausedNotice(decision)
    if (notice !== autoSyncNotice) {
      autoSyncNotice = notice
      render()
    }
    if (decision !== "ok") return
    store.set(throttleKey, recordAutoSyncAttempt(readThrottle(), now))
    void startSync(reason)
  }

  const isSessionEndedError = (error: unknown): boolean =>
    (error instanceof SyncRunError && error.code === "SYNC_SESSION_ENDED") ||
    isSessionInvalidError(error)

  async function startSync(reason?: string): Promise<void> {
    if (running || disposed) return
    const token = currentToken()
    if (!token) {
      progress = {
        ...progress,
        phase: "idle",
        message: copy.auth.idle,
        nextStep: undefined,
        errorCode: undefined,
        retryAt: undefined,
      }
      render()
      return
    }
    running = true
    pauseRequested = false
    cancelled = false
    try {
      if (reason) progress = { ...progress, message: reason, nextStep: undefined }
      const origin = PLATFORM_ORIGIN[platform]
      const fetchPage = createBrowserOjFetcher(gm)
      let retriedSession = false
      for (;;) {
        try {
          const account = await discoverOjAccount({
            platform,
            origin,
            fetchPage,
            currentPageHtml: document.documentElement.outerHTML,
            cookie: document.cookie,
          })
          const source = createOjPageSource({ platform, account, origin, fetchPage })
          const result = await runSync({
            client,
            token,
            source,
            account,
            requestId: ensureRequestId(),
            session: continuation,
            onProgress: (next) => {
              progress = next
              render()
            },
            shouldPause: () => pauseRequested,
            isCancelled: () => cancelled,
          })
          if (result.status === "completed") {
            store.set(lastSuccessKey, Date.now())
            clearRequestId()
          } else {
            continuation = result.continuation
            progress = result.progress
          }
          break
        } catch (error) {
          if (isSessionEndedError(error)) {
            // 旧 request_id 指向终态/过期会话，或会话 401：清掉持久 id 与内存 continuation，
            // 同一轮用新 request_id 自动重开一次；不是授权失效，不清 token 也不要求重新授权。
            clearRequestId()
            continuation = null
            if (!retriedSession) {
              retriedSession = true
              progress = {
                ...progress,
                phase: "starting",
                message: copy.sync.restartingSession,
                nextStep: undefined,
                errorCode: undefined,
                retryAt: undefined,
              }
              render()
              continue
            }
            progress = {
              ...progress,
              phase: "interrupted",
              message: copy.sync.interrupted,
              nextStep: undefined,
              errorCode:
                error instanceof PluginApiError
                  ? (error.code ?? PLUGIN_SYNC_SESSION_INVALID_CODE)
                  : "SYNC_SESSION_ENDED",
              retryAt: undefined,
            }
            break
          }
          throw error
        }
      }
    } catch (error) {
      if (isAuthorizationInvalidError(error)) {
        // 设备授权失效/被撤销：清本机 token 与断点，面板回未连接（下一步重新连接）。
        tokens.clear(platform)
        clearRequestId()
      } else if (error instanceof PluginApiError && error.kind === "unauthorized") {
        // 旧后端的 401 无法从上下文归类时：只清断点，避免下一轮复用死会话；token 留给授权码路径清理。
        clearRequestId()
      }
      // runSync 内部已按 describeSyncError 给出可执行文案；这里按同一分类补全下一步与冷却时间。
      const info = describeSyncError(error)
      const errorCode =
        error instanceof SyncRunError || error instanceof PluginApiError
          ? (error.code ?? info.errorCode)
          : info.errorCode
      progress = {
        ...progress,
        phase: info.cooldown ? "cooldown" : "error",
        message: info.reason,
        nextStep: info.nextStep,
        errorCode,
        retryAt: info.retryAt,
        sessionId: undefined,
      }
      continuation = null
    } finally {
      running = false
      render()
    }
  }

  const flow: AuthorizationFlow = createAuthorizationFlow({
    apiOrigin,
    client,
    tokens,
    clientVersion: USERSCRIPT_VERSION,
    locationOrigin: () => location.origin,
    openPopup: (url, target, features) => {
      globalThis.open?.(url, target, features)
    },
    onChange: (snapshot) => {
      // 授权流程的状态消息直接上屏；失败时进入 error 态，重新发起时回到 idle。
      progress = {
        ...progress,
        phase: snapshot.phase === "error" ? "error" : "idle",
        message: snapshot.message,
        errorCode: snapshot.phase === "error" ? snapshot.errorCode : undefined,
        nextStep: undefined,
        retryAt: undefined,
      }
      render()
      if (snapshot.phase === "connected") {
        // 授权页已回传 verifier/领取码并完成换 token：自动开始一次同步。
        void startSync(copy.triggers.afterAuth)
      }
    },
  })

  const onMessage = (event: MessageEvent): void => {
    // 授权页把 verifier / 领取码交给脚本：校验与 claim 轮询在 flow 内部完成并通过 onChange 上屏。
    flow.acceptMessage(event)
  }
  globalThis.addEventListener?.("message", onMessage)

  const onAction = (action: string): void => {
    switch (action) {
      case "connect":
        void flow.begin(platform)
        break
      case "sync":
      case "resume":
      case "retry":
        void startSync()
        break
      case "pause":
        pauseRequested = true
        break
      case "cancel":
        cancelled = true
        break
      case "forget":
        // 只清本机连接与断点；彻底撤销需用户在网页「管理授权」操作。
        flow.forget(platform)
        clearRequestId()
        progress = { ...createInitialProgress(platform), message: copy.auth.forgot }
        render()
        break
      case "close":
        panel?.toggle(false)
        break
      default:
        break
    }
  }

  const checkUpdate = async (): Promise<string> => {
    try {
      const result = await checkUserscriptUpdate({
        currentVersion: USERSCRIPT_VERSION,
        metaUrl: apiOrigin + "/userscript/jufe-algo-sync.meta.js",
        downloadUrl: apiOrigin + "/userscript/jufe-algo-sync.user.js",
        fetchImpl,
        now: () => Date.now(),
      })
      if (result.kind === "available") {
        const opened = globalThis.open?.(result.downloadUrl, "_blank", "noopener")
        return opened === null
          ? copy.update.availableBlocked(result.version)
          : copy.update.availableOpened(result.version)
      }
      return copy.update.latest(result.version)
    } catch {
      return copy.update.failure
    }
  }

  const mount = input.mountPanel ?? mountSyncPanel
  panel = mount({
    document,
    onAction: (action) => onAction(action),
    onAutoSyncChange: (minutes) => {
      // 面板里改完立即生效（周期复查用新间隔），并落新键；旧键不再写。
      autoSyncMinutes = minutes
      store.set(STORAGE_KEYS.autoSyncMinutes, minutes)
    },
    autoSyncMinutes,
    version: USERSCRIPT_VERSION,
    onCheckUpdate: checkUpdate,
    position: {
      get: () => store.get(STORAGE_KEYS.panelPosition),
      set: (position) => store.set(STORAGE_KEYS.panelPosition, position),
    },
  })
  render()

  // 自动同步的三个触发点：打开页面判一次、可见期间每 30 分钟复查、隐藏/关闭前补一次。
  // 全部走 autoSyncNow 的同一道闸（未连接/关闭/节流/正在同步）。
  const scheduler = createAutoSyncScheduler({
    document,
    window: globalThis as unknown as AutoSyncEventTarget,
    setInterval: (handler, milliseconds) => globalThis.setInterval(handler, milliseconds),
    clearInterval: (handle) => globalThis.clearInterval(handle as number),
    trigger: (reason) => autoSyncNow(reason),
    tickMs: AUTO_SYNC_TICK_MS,
  })
  scheduler.start()
  autoSyncNow(copy.triggers.pageOpen)

  return {
    platform,
    apiOrigin,
    flow,
    panel,
    startSync,
    pause() {
      pauseRequested = true
    },
    cancel() {
      cancelled = true
    },
    forget() {
      onAction("forget")
    },
    dispose() {
      disposed = true
      scheduler.dispose()
      globalThis.removeEventListener?.("message", onMessage)
      panel?.destroy()
      panel = null
    },
    progress: () => progress,
  }
}

/** 与旧入口保持兼容：只装配协议客户端，不发请求（供排障/二次开发）。 */
export function createUserscriptClient(
  overrides: Parameters<typeof createPluginClient>[0] = { baseUrl: DEFAULT_API_ORIGIN },
) {
  const gm = resolveGmGlobals(globalThis)
  return createPluginClient({ ...overrides, fetchImpl: resolveFetchImpl(gm) })
}

// 自动启动：只在洛谷/QOJ/AtCoder 页面生效；失败静默（面板会显示可读状态，不污染控制台）。
void startUserscript()
