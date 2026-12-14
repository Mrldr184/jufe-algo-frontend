/**
 * 油猴脚本协议层/授权/同步状态机的单测（W3d-07/08）。
 *
 * 直接 import packages/userscript/src 的真实实现（vitest 只做转译，不做 tsc），
 * 这样 npm run test 就能覆盖 auth / sync / protocol 的关键分支。
 */
import { createHash } from "node:crypto"
import { describe, expect, it, vi } from "vitest"
import {
  PLUGIN_HEADERS,
  PLUGIN_PROTOCOL_VERSION,
  PluginApiError,
  computePageDigest,
  createPluginClient,
  isSyncRestartExceeded,
  type PluginClient,
  type PluginSyncRecord,
} from "../../../../packages/userscript/src/protocol"
import {
  AUTHORIZE_MESSAGE_CLAIM,
  AUTHORIZE_MESSAGE_PKCE,
  claimWithRetry,
  createAuthorizationFlow,
  evaluateAuthorizeMessage,
} from "../../../../packages/userscript/src/auth"
import {
  AUTO_SYNC_MINUTE_OPTIONS,
  normalizeAutoSyncMinutes,
  shouldAutoSync,
} from "../../../../packages/userscript/src/autosync"
import {
  describeSyncError,
  runSync,
  SyncRunError,
  type PluginPageSource,
  type SyncProgress,
} from "../../../../packages/userscript/src/sync"
import { createMemoryStore, createTokenStore } from "../../../../packages/userscript/src/gm"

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
  it("computePageDigest 与 I-166 序列化逐字节一致（独立实现对照）", async () => {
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

  it("401 → unauthorized，文案可直接展示", async () => {
    const client = clientWith(async () =>
      fakeJsonResponse(401, { code: "UNAUTHENTICATED", detail: "插件凭据无效或已撤销。" }),
    )
    const error = await client.claim({ claimCode: CLAIM_CODE }).catch((value) => value)
    expect(error).toBeInstanceOf(PluginApiError)
    expect(error.kind).toBe("unauthorized")
    expect(error.status).toBe(401)
    expect(error.message).toContain("插件凭据无效或已撤销")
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
    expect(error.message).toContain("7 秒后重试")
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

  it("完整授权：begin → 页面 verifier → 手工领取码 → token 落 GM", async () => {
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
    const flow = createAuthorizationFlow({
      apiOrigin: API_ORIGIN,
      client,
      tokens,
      clientVersion: "0.3.0-test",
      locationOrigin: () => "https://www.luogu.com.cn",
      openPopup: (url) => {
        opened = url
      },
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
    expect(claim).toHaveBeenCalledWith({ claimCode: CLAIM_CODE })
    expect(exchangeToken).toHaveBeenCalledWith(
      expect.objectContaining({ code: "code-1", codeVerifier: VERIFIER }),
    )
    expect(tokens.load("LUOGU")?.token).toBe("device-token")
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

  it("面板文案与按钮同名：只说「连接 JUFE Algo」，不把领取码抛给学生", async () => {
    const flow = createAuthorizationFlow({
      apiOrigin: API_ORIGIN,
      client: { claim: vi.fn(), exchangeToken: vi.fn() } as unknown as PluginClient,
      tokens: createTokenStore(createMemoryStore(), API_ORIGIN),
      clientVersion: "0.3.0-test",
      openPopup: () => {},
    })

    expect(flow.snapshot().message).toContain("连接 JUFE Algo")
    expect(flow.snapshot().message).not.toContain("连接授权")
    expect(flow.snapshot().message).not.toContain("领取码")

    await flow.begin("QOJ")
    expect(flow.snapshot().message).not.toContain("领取码")
    expect(flow.snapshot().message).not.toContain("连接授权")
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
  it("start → page → status：两页 5 条，digest 用 I-166 口径", async () => {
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
    expect(error.message).toContain("重启次数已达上限")
  })

  it("401：同步失败并提示重新授权（progress 进入 error）", async () => {
    const client = makeClient({
      createSyncSession: vi.fn(async () => {
        throw new PluginApiError({
          kind: "unauthorized",
          message: "插件凭据无效或已撤销，请回网页重新授权。",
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
    expect(last.message).toContain("重新授权")
  })

  it("describeSyncError：429 冷却、409 重启上限、网络错误分类", () => {
    const now = 1_000
    const limited = describeSyncError(
      new PluginApiError({ kind: "rate-limited", message: "限流", retryAfterSeconds: 5 }),
      now,
    )
    expect(limited.cooldown).toBe(true)
    expect(limited.retryAt).toBe(now + 5000)

    const exceeded = describeSyncError(
      new PluginApiError({
        kind: "conflict",
        message: "x",
        status: 409,
        code: "SYNC_RESTART_EXCEEDED",
      }),
      now,
    )
    expect(exceeded.message).toContain("重启次数已达上限")
    expect(exceeded.cooldown).toBe(false)

    const network = describeSyncError(
      new PluginApiError({ kind: "network", message: "无法连接 JUFE Algo 服务器。" }),
      now,
    )
    expect(network.errorCode).toBe("NETWORK_ERROR")
  })

  it("自动同步：0=关闭、默认 30 分钟、到点触发（分钟口径）", () => {
    const minute = 60 * 1000
    expect(normalizeAutoSyncMinutes(0)).toBe(0)
    expect(normalizeAutoSyncMinutes(99)).toBe(60)
    expect(shouldAutoSync({ minutes: 0, lastSuccessfulSyncAt: 1, now: 10 * minute })).toBe(false)
    expect(shouldAutoSync({ minutes: 30, lastSuccessfulSyncAt: 1, now: 1 + 30 * minute })).toBe(
      true,
    )
    expect(shouldAutoSync({ minutes: 30, lastSuccessfulSyncAt: 1, now: 1 + minute })).toBe(false)
  })

  it("自动同步间隔只认 0/30/60/120/360：低于 30 钳到 30，无档位就近向下，0 仍是关闭", () => {
    expect(AUTO_SYNC_MINUTE_OPTIONS).toEqual([0, 30, 60, 120, 360])
    expect(normalizeAutoSyncMinutes(0)).toBe(0)
    for (const minutes of [30, 60, 120, 360]) {
      expect(normalizeAutoSyncMinutes(minutes)).toBe(minutes)
    }
    expect(normalizeAutoSyncMinutes(10)).toBe(30)
    expect(normalizeAutoSyncMinutes(90)).toBe(60)
    expect(normalizeAutoSyncMinutes(-1)).toBe(30)
    expect(normalizeAutoSyncMinutes(30.5)).toBe(30)
    expect(normalizeAutoSyncMinutes("60")).toBe(30)
    expect(normalizeAutoSyncMinutes(undefined)).toBe(30)
  })

  it("页间节流：两次上报起点间隔 ≥ page_delay_seconds，抓取与等待重叠", async () => {
    let virtualNow = 0
    const sleeps: number[] = []
    const submitAt: number[] = []
    const prefetched: number[] = []
    const client = makeClient({
      createSyncSession: vi.fn(async () => ({
        session: { ...SESSION, page_delay_seconds: 1 },
        replayed: false,
      })),
      submitPage: vi.fn(
        async ({ page, records }: { page: number; records: PluginSyncRecord[] }) => {
          submitAt.push(virtualNow)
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
    const source: PluginPageSource = {
      ...makePageSource(),
      prefetch: (page) => prefetched.push(page),
    }
    const result = await runSync({
      client,
      token: "device-token",
      source,
      requestId: "request-00000009",
      now: () => virtualNow,
      sleep: async (milliseconds) => {
        sleeps.push(milliseconds)
        virtualNow += milliseconds
      },
    })
    expect(result.status).toBe("completed")
    expect(submitAt).toHaveLength(2)
    expect(submitAt[1] - submitAt[0]).toBeGreaterThanOrEqual(1000)
    expect(sleeps).toEqual([1000])
    expect(prefetched.slice(0, 2)).toEqual([1, 2])
    expect(prefetched).not.toContain(3)
  })
})
