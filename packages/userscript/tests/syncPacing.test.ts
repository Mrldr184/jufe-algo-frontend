/**
 * 插件同步节奏不变量（《数据从哪里来》 / I-167）：
 * - 页序：严格按服务端回执的 next_expected_page 递增；restart 时从第 1 页重扫；
 * - 在途 ≤2：一次抓取（含预取）与一次上报最多两个并发操作；
 * - 每页间隔 ≥ page_delay_seconds（服务端换算）；page_delay 有 60s 防误配置上限。
 *
 * 独立用例：注入确定的 now/sleep 与内存版 client/source，只观察公开结果
 * （提交页序、提交时间、并发峰值），不连网络、不读 GM 存储。
 */
import { describe, expect, it } from "vitest"
import {
  MAX_PAGE_DELAY_SECONDS,
  runSync,
  type PluginPageSlice,
  type PluginPageSource,
} from "../src/sync"
import type {
  PluginClaimInput,
  PluginClaimResponse,
  PluginClient,
  PluginCreateSyncSessionInput,
  PluginSyncPageReceipt,
  PluginSyncRecord,
  PluginSyncSession,
  PluginSyncSessionLocator,
  PluginSyncSessionResult,
  PluginSyncSessionState,
  PluginSubmitPageInput,
  PluginTokenExchangeInput,
  PluginTokenResponse,
} from "../src/protocol"
import { ensureTestCrypto } from "./helpers"

ensureTestCrypto()

/** 一次同步的提交记录（page 与发起时间）。 */
interface SubmitEvent {
  page: number
  at: number
}

/** 并发计数（抓取 + 上报共享，验证在途上限）。 */
const createInflight = () => {
  let current = 0
  let peak = 0
  return {
    enter(): void {
      current += 1
      if (current > peak) peak = current
    },
    leave(): void {
      current -= 1
    },
    peak: (): number => peak,
  }
}

type Inflight = ReturnType<typeof createInflight>

/** 可控时钟：sleep 只推进注入的时间，不做真实等待。 */
const createTimeline = () => {
  let now = Date.UTC(2026, 11, 13, 8, 0, 0)
  const sleeps: number[] = []
  return {
    now: (): number => now,
    sleep: async (milliseconds: number): Promise<void> => {
      sleeps.push(milliseconds)
      now += milliseconds
    },
    sleeps,
  }
}

const record = (id: string): PluginSyncRecord => ({
  external_submit_id: id,
  problem_key: "P1001",
  problem_name: "A+B Problem",
  verdict: "AC",
  language: "C++",
  submitted_at: "2026-12-01T00:00:00Z",
})

/** 内存页面源：按页大小造记录，抓取与预取共用同一份缓存（在途抓取数约定 ≤1）。 */
class FixtureSource implements PluginPageSource {
  readonly platform = "LUOGU" as const
  readonly perPage = 2
  readonly fetched: number[] = []
  readonly prefetchCalls: number[] = []
  resetCalls = 0
  private pending = new Map<number, Promise<PluginPageSlice>>()

  constructor(
    private readonly sizes: number[],
    private readonly inflight: Inflight,
  ) {}

  remoteCount(): Promise<number> {
    return Promise.resolve(this.sizes.reduce((sum, size) => sum + size, 0))
  }

  prefetch(page: number): void {
    this.prefetchCalls.push(page)
    void this.load(page)
  }

  fetchPage(page: number): Promise<PluginPageSlice> {
    this.fetched.push(page)
    return this.load(page)
  }

  reset(): void {
    this.resetCalls += 1
    this.pending.clear()
  }

  private load(page: number): Promise<PluginPageSlice> {
    const cached = this.pending.get(page)
    if (cached) return cached
    const size = this.sizes[page - 1] ?? 0
    const slice: PluginPageSlice = {
      records: Array.from({ length: size }, (_, index) => record("p" + page + "-" + index)),
      hasNext: page < this.sizes.length,
    }
    const promise = (async () => {
      this.inflight.enter()
      try {
        // 让抓取与上报有机会重叠（验证在途上限，而不是依赖真实网络时序）。
        await Promise.resolve()
        await Promise.resolve()
        return slice
      } finally {
        this.inflight.leave()
      }
    })()
    this.pending.set(page, promise)
    return promise
  }
}

/** 内存协议客户端：记录每次上报的页与时间，按 hasNext 回执。 */
class FixtureClient implements PluginClient {
  readonly baseUrl = "https://example.test"
  readonly protocolVersion = 1
  readonly submits: SubmitEvent[] = []
  private restartPages: Set<number>

  constructor(
    private readonly inflight: Inflight,
    private readonly now: () => number,
    private readonly pageDelaySeconds: number,
    restartOnPage?: number,
  ) {
    this.restartPages = new Set(restartOnPage === undefined ? [] : [restartOnPage])
  }

  claim(_input: PluginClaimInput): Promise<PluginClaimResponse> {
    return Promise.reject(new Error("claim is not used by runSync"))
  }

  exchangeToken(_input: PluginTokenExchangeInput): Promise<PluginTokenResponse> {
    return Promise.reject(new Error("exchangeToken is not used by runSync"))
  }

  createSyncSession(input: PluginCreateSyncSessionInput): Promise<PluginSyncSessionResult> {
    const session: PluginSyncSession = {
      session_id: "session-1",
      session_token: "session-token",
      expected_page: 1,
      page_delay_seconds: this.pageDelaySeconds,
      expires_at: "2099-01-01T00:00:00Z",
      limits: { max_pages: 500, max_records: 10000, per_page: input.perPage },
    }
    return Promise.resolve({ session, replayed: false })
  }

  async submitPage(input: PluginSubmitPageInput): Promise<PluginSyncPageReceipt> {
    this.inflight.enter()
    try {
      this.submits.push({ page: input.page, at: this.now() })
      await Promise.resolve()
      await Promise.resolve()
      let next: number | undefined = input.hasNext ? input.page + 1 : undefined
      let completed = !input.hasNext
      if (this.restartPages.delete(input.page) && input.page > 1) {
        next = 1 // 服务端判定远端记录已变：要求从第 1 页重扫
        completed = false
      }
      return {
        page: input.page,
        accepted: input.records.length,
        duplicated: false,
        completed,
        next_expected_page: next,
      }
    } finally {
      this.inflight.leave()
    }
  }

  getSyncSession(_locator: PluginSyncSessionLocator): Promise<PluginSyncSessionState> {
    return Promise.resolve({
      session_id: "session-1",
      platform: "LUOGU",
      status: "DONE",
      pages_received: 3,
      records_received: 5,
      expected_page: 4,
      completed: true,
      expires_at: "2099-01-01T00:00:00Z",
      last_error: null,
    })
  }
}

/** runSync needs a token and request id; both are opaque strings to the state machine. */
const runFixture = async (options: {
  sizes: number[]
  pageDelaySeconds: number
  restartOnPage?: number
}) => {
  const timeline = createTimeline()
  const inflight = createInflight()
  const source = new FixtureSource(options.sizes, inflight)
  const client = new FixtureClient(
    inflight,
    timeline.now,
    options.pageDelaySeconds,
    options.restartOnPage,
  )
  const result = await runSync({
    client,
    token: "device-token",
    source,
    requestId: "request-12345678",
    now: timeline.now,
    sleep: timeline.sleep,
  })
  return { result, client, source, timeline, inflight }
}

describe("同步页序与限速", () => {
  it("按 1..N 顺序上报，两次上报起点间隔 ≥ page_delay_seconds，等待期间预取下一页", async () => {
    const cases = [
      {
        sizes: [2, 2, 1],
        pageDelaySeconds: 2,
        expectedPages: [1, 2, 3],
        expectedSleeps: [2000, 2000],
        expectedGap: 2000,
      },
      {
        sizes: [2, 2],
        pageDelaySeconds: 1,
        expectedPages: [1, 2],
        expectedSleeps: [1000],
        expectedGap: 1000,
      },
    ]
    for (const item of cases) {
      const { result, client, source, timeline } = await runFixture({
        sizes: item.sizes,
        pageDelaySeconds: item.pageDelaySeconds,
      })
      expect(result.status).toBe("completed")
      expect(client.submits.map((submit) => submit.page)).toEqual(item.expectedPages)
      expect(source.fetched).toEqual(item.expectedPages)
      // 预取按页序覆盖每一页且不越过最后一页（如两页场景不预取第 3 页）。
      expect([...new Set(source.prefetchCalls)]).toEqual(item.expectedPages)
      expect(source.prefetchCalls).not.toContain(item.expectedPages.length + 1)

      const gaps = client.submits
        .slice(1)
        .map((submit, index) => submit.at - client.submits[index]!.at)
      expect(gaps).toHaveLength(item.expectedPages.length - 1)
      for (const gap of gaps) expect(gap).toBeGreaterThanOrEqual(item.expectedGap)
      // 注入的 sleep 只用于限速等待（页数 - 1 次）。
      expect(timeline.sleeps).toEqual(item.expectedSleeps)
    }
  })

  it("page_delay_seconds=0 时不等待（间隔为 0 也合法）", async () => {
    const { result, client, timeline } = await runFixture({ sizes: [2, 2, 1], pageDelaySeconds: 0 })
    expect(result.status).toBe("completed")
    expect(timeline.sleeps).toEqual([])
    expect(client.submits.map((submit) => submit.page)).toEqual([1, 2, 3])
    const gaps = client.submits
      .slice(1)
      .map((submit, index) => submit.at - client.submits[index]!.at)
    for (const gap of gaps) expect(gap).toBe(0)
  })

  it("服务端给出夸张的 page_delay 时按 60s 上限钳制（防误配置卡死）", async () => {
    expect(MAX_PAGE_DELAY_SECONDS).toBe(60)
    const { result, timeline } = await runFixture({ sizes: [2, 2, 1], pageDelaySeconds: 999 })
    expect(result.status).toBe("completed")
    expect(timeline.sleeps).toEqual([60_000, 60_000])
  })

  it("抓取（含预取）与上报的并发在途数不超过 2", async () => {
    const { result, client, source, inflight } = await runFixture({
      sizes: [2, 2, 2, 1],
      pageDelaySeconds: 1,
    })
    expect(result.status).toBe("completed")
    expect(client.submits.map((submit) => submit.page)).toEqual([1, 2, 3, 4])
    expect(inflight.peak()).toBeLessThanOrEqual(2)
    // 防止“从未重叠”的空转断言：等待期间确实预取了后续页（spec：抓取与等待重叠）。
    expect(source.prefetchCalls).toEqual(expect.arrayContaining([2, 3]))
    expect(source.prefetchCalls).not.toContain(5)
  })
})

describe("远端记录变化时的重扫", () => {
  it("回执 next_expected_page=1 且本次页 >1：回到第 1 页重扫，页序重排", async () => {
    const cases = [
      { sizes: [2, 2, 1], expectedPages: [1, 2, 1, 2, 3] },
      { sizes: [2, 2], expectedPages: [1, 2, 1, 2] },
    ]
    for (const item of cases) {
      const { result, client, source } = await runFixture({
        sizes: item.sizes,
        pageDelaySeconds: 0,
        restartOnPage: 2,
      })
      expect(result.status).toBe("completed")
      expect(result.progress.restarts).toBe(1)
      // 第 2 页第一次上报后被告知回第 1 页：从第 1 页重扫，页序重排。
      expect(client.submits.map((submit) => submit.page)).toEqual(item.expectedPages)
      expect(source.resetCalls).toBe(1)
      // 重扫后从第 1 页重新预取，且不越过末页。
      expect([...new Set(source.prefetchCalls)]).toEqual(item.sizes.map((_, index) => index + 1))
      expect(source.prefetchCalls.filter((page) => page === 1)).toHaveLength(2)
      expect(source.prefetchCalls).not.toContain(item.sizes.length + 1)
    }
  })
})
