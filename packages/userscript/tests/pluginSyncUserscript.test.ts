/**
 * 油猴脚本协议层/授权/同步状态机的单测。
 *
 * 直接 import packages/userscript/src 的真实实现（vitest 只做转译，不做 tsc），
 * 这样 npm run test 就能覆盖 auth / sync / protocol 的关键分支。
 */
import { createHash } from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import {
  PLUGIN_AUTHORIZATION_INVALID_CODE,
  PLUGIN_HEADERS,
  PLUGIN_PROTOCOL_VERSION,
  PLUGIN_SYNC_SESSION_INVALID_CODE,
  PluginApiError,
  computePageDigest,
  createPluginClient,
  isAuthorizationInvalidError,
  isSessionInvalidError,
  isSyncRestartExceeded,
  type PluginClient,
  type PluginSyncRecord,
} from "../src/protocol"
import {
  AUTHORIZE_MESSAGE_CLAIM,
  AUTHORIZE_MESSAGE_PKCE,
  PLUGIN_RISK_VERSION,
  claimWithRetry,
  createAuthorizationFlow,
  evaluateAuthorizeMessage,
} from "../src/auth"
import {
  describeSyncError,
  runSync,
  SyncRunError,
  type PluginPageSource,
  type SyncProgress,
} from "../src/sync"
import { copy } from "../src/copy"
import { createMemoryStore, createTokenStore, tokenStorageKey } from "../src/gm"
import { OjPageError } from "../src/ojpages"

const API_ORIGIN = "https://jufe.example"
const NOW = "2026-12-09T00:00:00.000Z"
const VERIFIER = "p".repeat(43)
const CLAIM_CODE = "claimcode" + "a".repeat(16)

type FetchImpl = (url: string, init: RequestInit) => Promise<Response>

const fakeJsonResponse = (
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    headers: {
      get: (name: string) => headers[name.toLowerCase()] ?? headers[name] ?? null,
    },
    text: async () => JSON.stringify(body),
  }) as unknown as Response

const clientWith = (fetchImpl: FetchImpl) =>
  createPluginClient({ baseUrl: API_ORIGIN, clientVersion: "0.3.0-test", fetchImpl })

describe("protocol：digest / 错误映射 / 协议头", () => {
  it("computePageDigest 与后端 digest 口径逐字节一致（独立实现对照）", async () => {
    const records: PluginSyncRecord[] = [
      {
        external_submit_id: "1001",
        problem_key: "P1001",
        verdict: "AC",
        submitted_at: "2026-12-08T15:00:00.000Z",
        // 可选字段不参与 digest
        problem_name: "A + B",
        language: "C++",
        solved: true,
      },
      {
        external_submit_id: "1002",
        problem_key: "P1002",
        verdict: "WRONG_ANSWER",
        submitted_at: "2026-12-08T15:01:30.500Z",
      },
    ]
    const canonical = records
      .map(
        (record) =>
          record.external_submit_id +
          "\u001f" +
          record.problem_key +
          "\u001f" +
          record.verdict +
          "\u001f" +
          String(Date.parse(record.submitted_at)),
      )
      .join("\u001e")
    const expected = createHash("sha256").update(canonical, "utf8").digest("hex")
    await expect(computePageDigest(records)).resolves.toBe(expected)
    await expect(computePageDigest([])).resolves.toBe(
      createHash("sha256").update("", "utf8").digest("hex"),
    )
  })

  it("401 → unauthorized，保留服务端可展示说明", async () => {
    const detail = "插件凭据无效或已撤销。"
    const client = clientWith(async () =>
      fakeJsonResponse(401, { code: "UNAUTHENTICATED", detail }),
    )
    const error = await client.claim({ claimCode: CLAIM_CODE }).catch((value) => value)
    expect(error).toBeInstanceOf(PluginApiError)
    expect(error.kind).toBe("unauthorized")
    expect(error.status).toBe(401)
    expect(error.credential).toBe("none")
    expect(error.message).toContain(detail)
  })

  it("token 响应兼容：expires_at 为 string / null / 缺失 / 空串都能解析，token 不变", async () => {
    const cases: Array<{ label: string; body: Record<string, unknown>; expected?: string }> = [
      {
        label: "远未来字符串",
        body: { token: "tok", scope: "oj.sync", expires_at: "9999-12-31T00:00:00Z" },
        expected: "9999-12-31T00:00:00Z",
      },
      { label: "null", body: { token: "tok", scope: "oj.sync", expires_at: null } },
      { label: "缺失", body: { token: "tok", scope: "oj.sync" } },
      { label: "空串", body: { token: "tok", scope: "oj.sync", expires_at: "" } },
    ]
    for (const item of cases) {
      const client = clientWith(async () => fakeJsonResponse(200, item.body))
      const response = await client.exchangeToken({ code: "code-1", codeVerifier: VERIFIER })
      expect(response.token, item.label).toBe("tok")
      expect(response.scope, item.label).toBe("oj.sync")
      expect(response.expires_at, item.label).toBe(item.expected)
      if (item.expected === undefined) expect("expires_at" in response, item.label).toBe(false)
    }
    const broken = clientWith(async () =>
      fakeJsonResponse(200, { scope: "oj.sync", expires_at: null }),
    )
    const error = await broken
      .exchangeToken({ code: "code-1", codeVerifier: VERIFIER })
      .catch((value) => value)
    expect(error).toBeInstanceOf(PluginApiError)
    expect(error.kind).toBe("protocol")
  })

  it("401 按错误码与凭证上下文区分：设备授权失效 / 同步会话失效 / 旧后端按上下文兼容", async () => {
    const startRequest = () =>
      clientWith(async () =>
        fakeJsonResponse(401, {
          code: PLUGIN_AUTHORIZATION_INVALID_CODE,
          detail: "插件授权已失效或已撤销，请重新连接。",
        }),
      ).createSyncSession({
        token: "revoked-token",
        platform: "LUOGU",
        requestId: "request-00000001",
        perPage: 3,
        remoteCount: 5,
      })
    const authError = await startRequest().catch((value) => value)
    expect(authError).toBeInstanceOf(PluginApiError)
    expect(authError.kind).toBe("unauthorized")
    expect(authError.code).toBe(PLUGIN_AUTHORIZATION_INVALID_CODE)
    expect(authError.credential).toBe("device")
    expect(isAuthorizationInvalidError(authError)).toBe(true)
    expect(isSessionInvalidError(authError)).toBe(false)
    const authInfo = describeSyncError(authError)
    expect(authInfo.reason).toBe(copy.errors.authorizationInvalid.reason)
    expect(authInfo.nextStep).toBe(copy.errors.authorizationInvalid.nextStep)
    expect(authInfo.nextStep).toContain("连接 JUFE Algo")
    expect(authInfo.message).not.toContain("重新授权")

    const pageRequest = () =>
      clientWith(async () =>
        fakeJsonResponse(401, {
          code: PLUGIN_SYNC_SESSION_INVALID_CODE,
          detail: "同步会话已结束，将重新开始同步。",
        }),
      ).submitPage({
        sessionToken: "expired-session-token",
        sessionId: "session-1",
        page: 1,
        records: [],
        hasNext: false,
      })
    const sessionError = await pageRequest().catch((value) => value)
    expect(sessionError).toBeInstanceOf(PluginApiError)
    expect(sessionError.code).toBe(PLUGIN_SYNC_SESSION_INVALID_CODE)
    expect(sessionError.credential).toBe("session")
    expect(isSessionInvalidError(sessionError)).toBe(true)
    expect(isAuthorizationInvalidError(sessionError)).toBe(false)
    const sessionInfo = describeSyncError(sessionError)
    expect(sessionInfo.reason).toBe(copy.errors.sessionInvalid.reason)
    expect(sessionInfo.nextStep).toContain("继续同步")
    expect(sessionInfo.message).not.toContain("重新授权")

    // 旧后端只有 UNAUTHENTICATED：start（device）才算授权失效，pages（session）按会话失效自愈。
    const legacyClient = () =>
      clientWith(async () => fakeJsonResponse(401, { code: "UNAUTHENTICATED" }))
    const legacyStart = await legacyClient()
      .createSyncSession({
        token: "legacy-token",
        platform: "LUOGU",
        requestId: "request-00000001",
        perPage: 3,
        remoteCount: 5,
      })
      .catch((value) => value)
    expect(isAuthorizationInvalidError(legacyStart)).toBe(true)
    expect(isSessionInvalidError(legacyStart)).toBe(false)
    const legacyPage = await legacyClient()
      .submitPage({
        sessionToken: "session-token",
        sessionId: "session-1",
        page: 1,
        records: [],
        hasNext: false,
      })
      .catch((value) => value)
    expect(isSessionInvalidError(legacyPage)).toBe(true)
    expect(isAuthorizationInvalidError(legacyPage)).toBe(false)
    expect(legacyPage.credential).toBe("session")
  })

  it("426 → upgrade-required（版本闸门）", async () => {
    const client = clientWith(async () => fakeJsonResponse(426, { code: "UPGRADE_REQUIRED" }))
    const error = await client.claim({ claimCode: CLAIM_CODE }).catch((value) => value)
    expect(error.kind).toBe("upgrade-required")
    expect(error.message).toContain("插件协议版本过旧")
  })

  it("429 → rate-limited 且保留 Retry-After", async () => {
    const client = clientWith(async () =>
      fakeJsonResponse(
        429,
        { code: "RATE_LIMITED", detail: "请求过于频繁。" },
        { "Retry-After": "7" },
      ),
    )
    const error = await client.claim({ claimCode: CLAIM_CODE }).catch((value) => value)
    expect(error.kind).toBe("rate-limited")
    expect(error.retryAfterSeconds).toBe(7)
    expect(error.message).toContain("7")
    expect(error.message.length).toBeGreaterThan("7".length)
  })

  it("409 SYNC_RESTART_EXCEEDED → 固定终止提示 + 判定函数", async () => {
    const client = clientWith(async () =>
      fakeJsonResponse(409, { code: "SYNC_RESTART_EXCEEDED", detail: "restarts exceeded" }),
    )
    const error = await client
      .submitPage({
        sessionToken: "st",
        sessionId: "s1",
        page: 1,
        records: [],
        hasNext: false,
      })
      .catch((value) => value)
    expect(isSyncRestartExceeded(error)).toBe(true)
    expect(error.message).toContain("重启次数已达上限")
  })

  it("请求头：协议版本始终带；session 用 X-Plugin-Session-Token、start 用 X-Plugin-Token", async () => {
    const seen: RequestInit[] = []
    const client = clientWith(async (_url, init) => {
      seen.push(init)
      return fakeJsonResponse(200, {
        page: 1,
        accepted: 0,
        duplicated: false,
        completed: true,
      })
    })
    await client.submitPage({
      sessionToken: "session-token",
      sessionId: "s1",
      page: 1,
      records: [],
      hasNext: false,
    })
    const headers = seen[0].headers as Record<string, string>
    expect(headers[PLUGIN_HEADERS.protocolVersion]).toBe(String(PLUGIN_PROTOCOL_VERSION))
    expect(headers[PLUGIN_HEADERS.sessionToken]).toBe("session-token")

    const startSeen: RequestInit[] = []
    const startClient = clientWith(async (_url, init) => {
      startSeen.push(init)
      return fakeJsonResponse(201, {
        session_id: "s1",
        session_token: "st",
        expected_page: 1,
        page_delay_seconds: 0,
        expires_at: NOW,
        limits: { max_pages: 10, max_records: 20, per_page: 3 },
      })
    })
    await startClient.createSyncSession({
      token: "device-token",
      platform: "LUOGU",
      requestId: "request-00000001",
      perPage: 3,
      remoteCount: 5,
    })
    const startHeaders = startSeen[0].headers as Record<string, string>
    expect(startHeaders[PLUGIN_HEADERS.deviceToken]).toBe("device-token")
    expect(startHeaders[PLUGIN_HEADERS.protocolVersion]).toBe("1")
  })
})

describe("auth：授权页消息与 claim 轮询", () => {
  const expected = {
    apiOrigin: API_ORIGIN,
    expectedState: "state-abcdefghijklmnop",
    expectedPlatform: "LUOGU" as const,
  }

  it("接受页面 PKCE verifier 与领取码消息（origin 必须精确）", () => {
    const pkce = evaluateAuthorizeMessage({
      ...expected,
      event: {
        origin: API_ORIGIN,
        data: { type: AUTHORIZE_MESSAGE_PKCE, platform: "LUOGU", code_verifier: VERIFIER },
      },
    })
    expect(pkce).toEqual({ accept: true, kind: "pkce", platform: "LUOGU", verifier: VERIFIER })

    const claim = evaluateAuthorizeMessage({
      ...expected,
      event: {
        origin: API_ORIGIN,
        data: {
          type: AUTHORIZE_MESSAGE_CLAIM,
          platform: "LUOGU",
          claim_code: CLAIM_CODE,
          expires_at: NOW,
        },
      },
    })
    expect(claim.accept).toBe(true)
    if (claim.accept && claim.kind === "claim") {
      expect(claim.claimCode).toBe(CLAIM_CODE)
      expect(claim.expiresAt).toBe(NOW)
    }
  })

  it("拒绝：错误 origin / 平台不符 / 非法领取码", () => {
    expect(
      evaluateAuthorizeMessage({
        ...expected,
        event: {
          origin: "https://evil.example",
          data: { type: AUTHORIZE_MESSAGE_PKCE, platform: "LUOGU", code_verifier: VERIFIER },
        },
      }),
    ).toEqual({ accept: false, reason: "origin_mismatch" })

    expect(
      evaluateAuthorizeMessage({
        ...expected,
        event: {
          origin: API_ORIGIN,
          data: { type: AUTHORIZE_MESSAGE_PKCE, platform: "QOJ", code_verifier: VERIFIER },
        },
      }),
    ).toEqual({ accept: false, reason: "platform_mismatch" })

    expect(
      evaluateAuthorizeMessage({
        ...expected,
        event: {
          origin: API_ORIGIN,
          data: { type: AUTHORIZE_MESSAGE_CLAIM, platform: "LUOGU", claim_code: "short" },
        },
      }),
    ).toEqual({ accept: false, reason: "invalid_payload" })
  })

  it("claimWithRetry：可恢复错误退避重试，终态错误立即抛出", async () => {
    const reverseSensitive = vi
      .fn()
      .mockRejectedValueOnce(
        new PluginApiError({ kind: "rate-limited", message: "限流", retryAfterSeconds: 1 }),
      )
      .mockResolvedValueOnce({ plugin_code: "code-1", expires_at: NOW })
    const sleep = vi.fn(async () => {})
    const response = await claimWithRetry({
      client: { claim: reverseSensitive } as unknown as PluginClient,
      claimCode: CLAIM_CODE,
      sleep,
      intervalMs: 1,
      maxAttempts: 3,
    })
    expect(response.plugin_code).toBe("code-1")
    expect(reverseSensitive).toHaveBeenCalledTimes(2)
    expect(sleep).toHaveBeenCalledTimes(1)

    const terminal = vi
      .fn()
      .mockRejectedValue(
        new PluginApiError({ kind: "conflict", message: "领取码已被使用", code: "ALREADY_EXISTS" }),
      )
    await expect(
      claimWithRetry({
        client: { claim: terminal } as unknown as PluginClient,
        claimCode: CLAIM_CODE,
        sleep: async () => {},
        maxAttempts: 3,
      }),
    ).rejects.toBeInstanceOf(PluginApiError)
    expect(terminal).toHaveBeenCalledTimes(1)
  })

  it("完整授权：begin → 页面 verifier → 手工领取码 → token 落 GM，文案不再提有效期", async () => {
    const store = createMemoryStore()
    const tokens = createTokenStore(store, API_ORIGIN)
    const claim = vi.fn(async () => ({ plugin_code: "code-1", expires_at: NOW }))
    const exchangeToken = vi.fn(async () => ({
      token: "device-token",
      expires_at: NOW,
      scope: "oj.sync",
    }))
    const client = { claim, exchangeToken } as unknown as PluginClient
    let opened = ""
    const messages: string[] = []
    const flow = createAuthorizationFlow({
      apiOrigin: API_ORIGIN,
      client,
      tokens,
      clientVersion: "0.5.0-test",
      locationOrigin: () => "https://www.luogu.com.cn",
      openPopup: (url) => {
        opened = url
      },
      onChange: (snapshot) => messages.push(snapshot.message),
    })

    await flow.begin("LUOGU")
    expect(opened).toContain("/plugin/authorize?")
    expect(new URL(opened).searchParams.get("origin")).toBe("https://www.luogu.com.cn")

    flow.acceptMessage({
      origin: API_ORIGIN,
      data: { type: AUTHORIZE_MESSAGE_PKCE, platform: "LUOGU", code_verifier: VERIFIER },
    })
    const result = await flow.submitClaimCode(CLAIM_CODE)
    expect(result.ok).toBe(true)
    expect(result.message).toContain("已连接")
    expect(result.message).toContain("开启自动同步")
    expect(result.message).not.toContain("以后打开页面会自动同步")
    expect(claim).toHaveBeenCalledWith({ claimCode: CLAIM_CODE })
    expect(exchangeToken).toHaveBeenCalledWith(
      expect.objectContaining({ code: "code-1", codeVerifier: VERIFIER }),
    )
    expect(tokens.load("LUOGU")?.token).toBe("device-token")
    expect(flow.snapshot().phase).toBe("connected")
    expect("expiresAt" in flow.snapshot()).toBe(false)
    for (const message of messages) {
      expect(message).not.toContain("90 天")
      expect(message).not.toContain("凭据有效至")
    }
  })

  it("旧 token 兼容：缺失/空/已过期的 expiresAt 仍视为已连接，不要求重新授权", () => {
    const store = createMemoryStore()
    const tokens = createTokenStore(store, API_ORIGIN)
    const key = tokenStorageKey(API_ORIGIN, "LUOGU")
    const flowWith = () =>
      createAuthorizationFlow({
        apiOrigin: API_ORIGIN,
        client: { claim: vi.fn(), exchangeToken: vi.fn() } as unknown as PluginClient,
        tokens,
        clientVersion: "0.5.0-test",
        openPopup: () => {},
      })

    for (const raw of [
      { token: "legacy-token", expiresAt: "2020-01-01T00:00:00Z", platform: "LUOGU" },
      { token: "legacy-token", expiresAt: "", platform: "LUOGU", savedAt: 1 },
      { token: "legacy-token", platform: "LUOGU" },
      JSON.stringify({ token: "legacy-token", expiresAt: "2001-01-01T00:00:00Z" }),
    ]) {
      store.set(key, raw)
      expect(tokens.load("LUOGU")?.token).toBe("legacy-token")
      const flow = flowWith()
      expect(flow.token("LUOGU")?.token).toBe("legacy-token")
      expect(flow.snapshot().phase).toBe("connected")
      expect(flow.snapshot().message).not.toContain("90 天")
    }

    store.set(key, { token: "", expiresAt: "2099-01-01T00:00:00Z" })
    expect(tokens.load("LUOGU")).toBeNull()
    store.set(key, "{bad json")
    expect(tokens.load("LUOGU")).toBeNull()
  })

  it("token 响应省略 expires_at 也能完成连接并落 GM", async () => {
    const store = createMemoryStore()
    const tokens = createTokenStore(store, API_ORIGIN)
    const flow = createAuthorizationFlow({
      apiOrigin: API_ORIGIN,
      client: {
        claim: vi.fn(async () => ({ plugin_code: "code-1", expires_at: NOW })),
        exchangeToken: vi.fn(async () => ({
          token: "device-token-no-expiry",
          scope: "oj.sync",
        })),
      } as unknown as PluginClient,
      tokens,
      clientVersion: "0.5.0-test",
      openPopup: () => {},
    })
    await flow.begin("QOJ")
    flow.acceptMessage({
      origin: API_ORIGIN,
      data: { type: AUTHORIZE_MESSAGE_PKCE, platform: "QOJ", code_verifier: VERIFIER },
    })
    const result = await flow.submitClaimCode(CLAIM_CODE)
    expect(result.ok).toBe(true)
    expect(tokens.load("QOJ")?.token).toBe("device-token-no-expiry")
    expect(tokens.load("QOJ")?.expiresAt).toBeUndefined()
    expect(flow.token("QOJ")?.token).toBe("device-token-no-expiry")
  })

  it("risk_version 422：保持需重新确认授权，且不落 token", async () => {
    const store = createMemoryStore()
    const tokens = createTokenStore(store, API_ORIGIN)
    const exchangeToken = vi.fn(async () => {
      throw new PluginApiError({
        kind: "unprocessable",
        status: 422,
        code: "UNPROCESSABLE",
        detail: "授权规则已更新，请重新确认授权。",
        message: "换取设备令牌失败：授权规则已更新，请重新确认授权。",
      })
    })
    const flow = createAuthorizationFlow({
      apiOrigin: API_ORIGIN,
      client: {
        claim: vi.fn(async () => ({ plugin_code: "code-1", expires_at: NOW })),
        exchangeToken,
      } as unknown as PluginClient,
      tokens,
      clientVersion: "0.5.0-test",
      openPopup: () => {},
    })
    await flow.begin("LUOGU")
    flow.acceptMessage({
      origin: API_ORIGIN,
      data: { type: AUTHORIZE_MESSAGE_PKCE, platform: "LUOGU", code_verifier: VERIFIER },
    })
    const result = await flow.submitClaimCode(CLAIM_CODE)
    expect(result.ok).toBe(false)
    expect(exchangeToken).toHaveBeenCalledWith(
      expect.objectContaining({ riskVersion: PLUGIN_RISK_VERSION }),
    )
    expect(flow.snapshot().phase).toBe("error")
    expect(flow.snapshot().message).toContain("重新确认授权")
    expect(flow.snapshot().message).toContain("连接 JUFE Algo")
    expect(tokens.load("LUOGU")).toBeNull()
  })

  it("领取码快路径消息会自动 claim → exchange", async () => {
    const store = createMemoryStore()
    const tokens = createTokenStore(store, API_ORIGIN)
    const claim = vi.fn(async () => ({ plugin_code: "code-2", expires_at: NOW }))
    const exchangeToken = vi.fn(async () => ({
      token: "device-token-2",
      expires_at: NOW,
      scope: "oj.sync",
    }))
    const flow = createAuthorizationFlow({
      apiOrigin: API_ORIGIN,
      client: { claim, exchangeToken } as unknown as PluginClient,
      tokens,
      clientVersion: "0.3.0-test",
      openPopup: () => {},
    })
    await flow.begin("QOJ")
    flow.acceptMessage({
      origin: API_ORIGIN,
      data: { type: AUTHORIZE_MESSAGE_PKCE, platform: "QOJ", code_verifier: VERIFIER },
    })
    flow.acceptMessage({
      origin: API_ORIGIN,
      data: { type: AUTHORIZE_MESSAGE_CLAIM, platform: "QOJ", claim_code: CLAIM_CODE },
    })
    await vi.waitFor(() => expect(flow.snapshot().phase).toBe("connected"))
    expect(tokens.load("QOJ")?.token).toBe("device-token-2")
  })

  it("授权流程状态有可展示提示，不暴露领取码", async () => {
    const flow = createAuthorizationFlow({
      apiOrigin: API_ORIGIN,
      client: { claim: vi.fn(), exchangeToken: vi.fn() } as unknown as PluginClient,
      tokens: createTokenStore(createMemoryStore(), API_ORIGIN),
      clientVersion: "0.3.0-test",
      openPopup: () => {},
    })

    expect(flow.snapshot().phase).toBe("idle")
    expect(flow.snapshot().message.trim().length).toBeGreaterThan(0)
    expect(flow.snapshot().message).not.toContain(CLAIM_CODE)

    await flow.begin("QOJ")
    expect(flow.snapshot().phase).toBe("awaiting-claim-code")
    expect(flow.snapshot().message.trim().length).toBeGreaterThan(0)
    expect(flow.snapshot().message).not.toContain(CLAIM_CODE)
  })
})

const RECORD = (id: string, verdict: PluginSyncRecord["verdict"] = "AC"): PluginSyncRecord => ({
  external_submit_id: id,
  problem_key: "P" + id,
  verdict,
  submitted_at: "2026-12-08T15:00:00.000Z",
})

const PAGES: PluginSyncRecord[][] = [
  [RECORD("1"), RECORD("2"), RECORD("3")],
  [RECORD("4"), RECORD("5")],
]

const makePageSource = (): PluginPageSource => ({
  platform: "LUOGU",
  perPage: 3,
  remoteCount: async () => 5,
  fetchPage: async (page) => ({
    records: PAGES[page - 1] ?? [],
    hasNext: page < PAGES.length,
  }),
})

const SESSION = {
  session_id: "session-1",
  session_token: "session-token-1",
  expected_page: 1,
  page_delay_seconds: 0,
  expires_at: NOW,
  limits: { max_pages: 10, max_records: 100, per_page: 3 },
}

const finalState = (pages: number, records: number) => ({
  session_id: "session-1",
  platform: "LUOGU" as const,
  status: "DONE" as const,
  pages_received: pages,
  records_received: records,
  expected_page: pages + 1,
  completed: true,
  expires_at: NOW,
  last_error: null,
})

const makeClient = (overrides: Partial<Record<keyof PluginClient, unknown>> = {}) =>
  ({
    claim: vi.fn(),
    exchangeToken: vi.fn(),
    createSyncSession: vi.fn(async () => ({ session: SESSION, replayed: false })),
    submitPage: vi.fn(async ({ page, records }: { page: number; records: PluginSyncRecord[] }) => ({
      page,
      accepted: records.length,
      duplicated: false,
      completed: page === 2,
      next_expected_page: page + 1,
    })),
    getSyncSession: vi.fn(async () => finalState(2, 5)),
    ...overrides,
  }) as unknown as PluginClient

describe("sync：状态机（成功 / 断点 / restart / 失败）", () => {
  it("start → page → status：两页 5 条，digest 与后端口径一致", async () => {
    const submitted: Array<{ page: number; digest: string }> = []
    const client = makeClient({
      submitPage: vi.fn(
        async ({
          page,
          records,
          digest,
        }: {
          page: number
          records: PluginSyncRecord[]
          digest?: string
        }) => {
          submitted.push({ page, digest: digest ?? "" })
          return {
            page,
            accepted: records.length,
            duplicated: false,
            completed: page === 2,
            next_expected_page: page + 1,
          }
        },
      ),
    })
    const phases: SyncProgress["phase"][] = []
    const result = await runSync({
      client,
      token: "device-token",
      source: makePageSource(),
      requestId: "request-00000001",
      onProgress: (progress) => phases.push(progress.phase),
    })
    expect(result.status).toBe("completed")
    if (result.status !== "completed") return
    expect(result.state.records_received).toBe(5)
    expect(phases[0]).toBe("starting")
    expect(phases[phases.length - 1]).toBe("completed")
    expect(phases.filter((phase) => phase === "syncing").length).toBeGreaterThanOrEqual(2)
    expect(submitted.map((item) => item.page)).toEqual([1, 2])
    await expect(computePageDigest(PAGES[0])).resolves.toBe(submitted[0].digest)
    await expect(computePageDigest(PAGES[1])).resolves.toBe(submitted[1].digest)
  })

  it("断点：暂停返回 continuation，继续后从 expected_page 接着跑", async () => {
    let pause = false
    const client = makeClient()
    const paused = await runSync({
      client,
      token: "device-token",
      source: makePageSource(),
      requestId: "request-00000002",
      shouldPause: () => pause,
      onProgress: (progress) => {
        if (progress.pagesReceived >= 1) pause = true
      },
    })
    expect(paused.status).toBe("paused")
    if (paused.status !== "paused") return
    expect(paused.continuation.expectedPage).toBe(2)

    pause = false
    const resumed = await runSync({
      client,
      token: "device-token",
      source: makePageSource(),
      requestId: "request-00000002",
      session: paused.continuation,
    })
    expect(resumed.status).toBe("completed")
    if (resumed.status !== "completed") return
    expect(resumed.state.records_received).toBe(5)
  })

  it("restart：回执 next_expected_page=1 时从第 1 页重扫，计数不超过 3", async () => {
    let page2Count = 0
    const pages: number[] = []
    const client = makeClient({
      submitPage: vi.fn(
        async ({ page, records }: { page: number; records: PluginSyncRecord[] }) => {
          pages.push(page)
          if (page === 2) {
            page2Count += 1
            if (page2Count === 1) {
              return {
                page,
                accepted: 0,
                duplicated: false,
                completed: false,
                next_expected_page: 1,
              }
            }
          }
          return {
            page,
            accepted: records.length,
            duplicated: false,
            completed: page === 2,
            next_expected_page: page + 1,
          }
        },
      ),
    })
    const result = await runSync({
      client,
      token: "device-token",
      source: makePageSource(),
      requestId: "request-00000003",
    })
    expect(result.status).toBe("completed")
    expect(result.progress.restarts).toBe(1)
    expect(pages).toEqual([1, 2, 1, 2])
  })

  it("restart 超过上限：终止并给出 SYNC_RESTART_EXCEEDED 提示", async () => {
    const client = makeClient({
      submitPage: vi.fn(
        async ({ page, records }: { page: number; records: PluginSyncRecord[] }) => ({
          page,
          accepted: records.length,
          duplicated: false,
          completed: false,
          next_expected_page: page > 1 ? 1 : 2,
        }),
      ),
    })
    const error = await runSync({
      client,
      token: "device-token",
      source: makePageSource(),
      requestId: "request-00000004",
    }).catch((value) => value)
    expect(error).toBeInstanceOf(SyncRunError)
    expect(error.code).toBe("RESTART_EXCEEDED")
    expect(error.message.trim().length).toBeGreaterThan(0)
  })

  it("401 授权失效：同步失败并给原因+重新连接下一步（progress 进入 error）", async () => {
    const client = makeClient({
      createSyncSession: vi.fn(async () => {
        throw new PluginApiError({
          kind: "unauthorized",
          message: "插件授权已失效或已撤销，请重新连接。",
          status: 401,
          code: "UNAUTHENTICATED",
        })
      }),
    })
    const snapshots: SyncProgress[] = []
    const error = await runSync({
      client,
      token: "revoked",
      source: makePageSource(),
      requestId: "request-00000005",
      onProgress: (progress) => snapshots.push(progress),
    }).catch((value) => value)
    expect(error).toBeInstanceOf(PluginApiError)
    const last = snapshots[snapshots.length - 1]
    expect(last.phase).toBe("error")
    expect(last.errorCode).toBe("UNAUTHENTICATED")
    expect(last.message).toBe(copy.errors.authorizationInvalid.reason)
    expect(last.nextStep).toBe(copy.errors.authorizationInvalid.nextStep)
    expect(last.message + " " + (last.nextStep ?? "")).not.toContain("重新授权")
  })

  it("会话失效（PLUGIN_SYNC_SESSION_INVALID）：runSync 不进入最终错误态，交由调用方重开", async () => {
    const client = makeClient({
      submitPage: vi.fn(async () => {
        throw new PluginApiError({
          kind: "unauthorized",
          message: "同步会话已结束，将重新开始同步。",
          status: 401,
          code: PLUGIN_SYNC_SESSION_INVALID_CODE,
          credential: "session",
        })
      }),
    })
    const snapshots: SyncProgress[] = []
    const error = await runSync({
      client,
      token: "device-token",
      source: makePageSource(),
      requestId: "request-00000006",
      onProgress: (progress) => snapshots.push(progress),
    }).catch((value) => value)
    expect(error).toBeInstanceOf(PluginApiError)
    expect(isSessionInvalidError(error)).toBe(true)
    expect(snapshots.some((snapshot) => snapshot.phase === "error")).toBe(false)
  })

  it("describeSyncError：429/409 冷却与重启上限、网络错误分类", () => {
    const now = 1_000
    const limited = describeSyncError(
      new PluginApiError({ kind: "rate-limited", message: "限流", retryAfterSeconds: 5 }),
      now,
    )
    expect(limited.cooldown).toBe(true)
    expect(limited.retryAt).toBe(now + 5000)
    expect(limited.reason).toBe(copy.errors.rateLimited.reason)
    expect(limited.nextStep).toBe(copy.errors.rateLimited.nextStep)

    const exceeded = describeSyncError(
      new PluginApiError({
        kind: "conflict",
        message: "x",
        status: 409,
        code: "SYNC_RESTART_EXCEEDED",
      }),
      now,
    )
    expect(exceeded.errorCode).toBe("SYNC_RESTART_EXCEEDED")
    expect(exceeded.reason).toBe(copy.errors.restartExceeded.reason)
    expect(exceeded.nextStep).toBe(copy.errors.restartExceeded.nextStep)
    expect(exceeded.cooldown).toBe(false)

    const network = describeSyncError(
      new PluginApiError({ kind: "network", message: "无法连接 JUFE Algo 服务器。" }),
      now,
    )
    expect(network.errorCode).toBe("NETWORK_ERROR")
    expect(network.reason).toBe(copy.errors.network.reason)
    expect(network.nextStep).toBe(copy.errors.network.nextStep)
  })

  it("describeSyncError 与文案表对齐：登录/人机验证/解析/账号/升级/restart/limit", () => {
    const check = (error: unknown, key: keyof typeof copy.errors) => {
      const info = describeSyncError(error, 1_000)
      expect(info.reason, key).toBe(copy.errors[key].reason)
      expect(info.nextStep, key).toBe(copy.errors[key].nextStep)
      expect(info.message, key).toBe(copy.errors[key].reason + " " + copy.errors[key].nextStep)
      expect(info.message, key).not.toContain("重新授权")
    }
    check(new OjPageError("LOGIN_REQUIRED", "请先登录"), "loginRequired")
    check(new OjPageError("CHALLENGE", "人机验证"), "challenge")
    check(new OjPageError("LAYOUT_CHANGED", "页面结构变化"), "layoutChanged")
    check(new OjPageError("ACCOUNT_MISMATCH", "账号不一致"), "accountMismatch")
    check(
      new PluginApiError({
        kind: "unprocessable",
        status: 422,
        code: "UNPROCESSABLE",
        detail: "该授权已记录另一个 OJ 账号，如需更换请先撤销或解除该平台授权并重新授权。",
        message: "创建同步会话失败：该授权已记录另一个 OJ 账号",
      }),
      "accountConflict",
    )
    check(
      new PluginApiError({
        kind: "upgrade-required",
        status: 426,
        code: "UPGRADE_REQUIRED",
        message: "插件协议版本过旧",
      }),
      "upgradeRequired",
    )
    check(
      new PluginApiError({
        kind: "timeout",
        message: "请求超时",
      }),
      "timeout",
    )
    check(
      new PluginApiError({
        kind: "conflict",
        status: 409,
        code: "FAILED_PRECONDITION",
        detail: "页面变化过于频繁，请稍后重试。",
        message: "上报同步分页失败：页面变化过于频繁，请稍后重试。",
      }),
      "restartExceeded",
    )
    check(
      new PluginApiError({
        kind: "unprocessable",
        status: 422,
        code: "SYNC_LIMIT_EXCEEDED",
        detail: "同步数据量超过上限，会话已终止。",
        message: "上报同步分页失败：同步数据量超过上限，会话已终止。",
      }),
      "limitExceeded",
    )
    check(new SyncRunError("RESTART_EXCEEDED", "重启超限"), "restartExceeded")
    check(new SyncRunError("PAGE_LIMIT", "记录数超过单次上限"), "limitExceeded")
    check(new SyncRunError("SOURCE_INVALID", "解析失败"), "sourceInvalid")
  })

  it("冷却与阻塞错误区分：SYNC_COOLDOWN 带 retryAt，SYNC_SESSION_BUSY 不带", () => {
    const cooldown = describeSyncError(
      new PluginApiError({
        kind: "conflict",
        status: 409,
        code: "SYNC_COOLDOWN",
        message: "稍后再试",
      }),
      1_000,
    )
    expect(cooldown.cooldown).toBe(true)
    expect(cooldown.retryAt).toBe(1_000 + 5 * 60 * 1000)
    expect(cooldown.reason).toBe(copy.errors.busy.reason)
    expect(cooldown.nextStep).toBe(copy.errors.rateLimited.nextStep)
    expect(cooldown.nextStep).toContain("稍后重试")

    const busy = describeSyncError(
      new PluginApiError({
        kind: "conflict",
        status: 409,
        code: "SYNC_SESSION_BUSY",
        detail: "已有同步在进行，请稍后再试。",
        message: "创建同步会话失败：已有同步在进行，请稍后再试。",
      }),
      1_000,
    )
    expect(busy.cooldown).toBe(false)
    expect(busy.retryAt).toBeUndefined()
    expect(busy.nextStep).toBe(copy.errors.busy.nextStep)
    expect(busy.nextStep).not.toContain("稍后重试")
  })
})
