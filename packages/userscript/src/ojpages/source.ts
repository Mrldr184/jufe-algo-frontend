// =============================================================================
// packages/userscript/src/ojpages/source.ts — 洛谷 / QOJ 分页数据源（PluginPageSource）
//
// 职责：洛谷 / QOJ 分页数据源（ATCODER 委托给 atcoder/source.ts）：remoteCount 只读第 1 页
//       估算总数；按页缓存/预取抓取；单页瞬时错误退避重试；restart 时丢弃旧缓存。
// 不负责：AtCoder 逻辑分页细节（atcoder/source.ts）、账号发现（discover.ts）、同步状态机（sync.ts）。
// 依赖：protocol 的每页上限、urls、luogu/qoj parser、source-options、atcoder/source。
// 约束：任意时刻在途抓取 ≤1（加串行上报后总在途 ≤2）；reset 后旧代次结果不写缓存；
//       URL 由固定模板 + 已校验账号/页码构造；只读提交元数据。
// =============================================================================
import { PLUGIN_LIMITS } from "../../../oj-protocol/src"
import { PLUGIN_PER_PAGE_LIMITS } from "../protocol"
import type { PluginPageSlice, PluginPageSource } from "../sync"
import { OjPageError, type OjRecordPage } from "./types"
import { buildOjRecordUrl } from "./urls"
import {
  PLUGIN_PAGE_FETCH_RETRIES,
  PLUGIN_PAGE_RETRY_BASE_MS,
  defaultRetrySleep,
  isTransientFetchError,
  type OjPageSourceOptions,
} from "./source-options"
import { parseLuoguRecordPage } from "./luogu"
import { isQojChallenge } from "./qoj/page"
import { parseQojRecordPage } from "./qoj/record"
import { createAtCoderOjPageSource } from "./atcoder/source"

/**
 * 创建 OJ 页面数据源（同步用）。
 *
 * 不再做「逐页扫完再上报」的串行预扫：remoteCount() 只读第 1 页，用页面自带 count
 * 估总页数；抓取移到主循环逐页进行，由 prefetch() 在上一页上报/限速等待期间预取下一页，
 * 因此任意时刻最多 1 个抓取在途（再加 1 个串行上报，在途 ≤2）。
 * 单页失败按 500/1000/2000ms 指数退避重试 3 次；页数超过平台上限抛 PAGE_LIMIT。
 */
export function createOjPageSource(options: OjPageSourceOptions): PluginPageSource {
  if (options.platform === "ATCODER") return createAtCoderOjPageSource(options)
  const platform = options.platform
  const perPage = options.perPage ?? PLUGIN_PER_PAGE_LIMITS[platform]
  const maxPages = PLUGIN_LIMITS[platform].maxPages
  const retrySleep = options.retrySleep ?? defaultRetrySleep
  const cache = new Map<number, OjRecordPage>()
  const pending = new Map<number, Promise<OjRecordPage>>()
  let generation = 0
  let totalRecords: number | null = null

  const fetchOnce = async (page: number): Promise<OjRecordPage> => {
    const requestedUrl = buildOjRecordUrl(platform, options.origin, options.account, page)
    const response = await options.fetchPage(requestedUrl)
    // Cloudflare 挑战常以 403/503 返回：先识别挑战页，避免被误报成登录失效或可重试的临时错误。
    if (platform === "QOJ" && isQojChallenge(response.text)) {
      throw new OjPageError(
        "CHALLENGE",
        "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
      )
    }
    if (response.status === 401 || response.status === 403) {
      throw new OjPageError("LOGIN_REQUIRED", "OJ 登录态已失效，请重新登录后再同步。")
    }
    if (response.status === 404) {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 记录页暂时不可用，请稍后重试。")
    }
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError(
        "PAGE_UNAVAILABLE",
        "OJ 记录页返回 HTTP " + response.status + "，请稍后重试。",
      )
    }
    return platform === "LUOGU"
      ? parseLuoguRecordPage(response.text, { expectedUid: options.account, page })
      : parseQojRecordPage(response.text, {
          expectedUsername: options.account,
          page,
          requestedUrl,
          finalUrl: response.url || requestedUrl,
        })
  }

  const fetchWithRetry = async (page: number): Promise<OjRecordPage> => {
    let retries = 0
    for (;;) {
      try {
        return await fetchOnce(page)
      } catch (error) {
        if (!isTransientFetchError(error) || retries >= PLUGIN_PAGE_FETCH_RETRIES) throw error
        retries += 1
        await retrySleep(PLUGIN_PAGE_RETRY_BASE_MS * 2 ** (retries - 1))
      }
    }
  }

  /** 取第 page 页：命中缓存直接返回；已有在途请求复用之；否则发起一次抓取并缓存。 */
  const load = (page: number): Promise<OjRecordPage> => {
    const cached = cache.get(page)
    if (cached) return Promise.resolve(cached)
    const inFlight = pending.get(page)
    if (inFlight) return inFlight
    const startedAt = generation
    const task = fetchWithRetry(page).then(
      (parsed) => {
        pending.delete(page)
        // reset()（restart 重扫）之后才返回的旧抓取结果直接丢弃，不写缓存。
        if (startedAt === generation) cache.set(page, parsed)
        return parsed
      },
      (error: unknown) => {
        pending.delete(page)
        throw error
      },
    )
    // 预取没有立即 await 的接收方：先挂一个空 catch，避免 unhandledRejection；
    // 错误仍会通过返回的同一个 promise 在 fetchPage 处照常抛出。
    void task.catch(() => {})
    pending.set(page, task)
    return task
  }

  return {
    platform,
    perPage,
    async remoteCount() {
      if (totalRecords !== null) return totalRecords
      // 只读第 1 页：洛谷页内自带 count（远端总数，权威）；QOJ 页面没有总数，
      // 单页可确定，多页时声明 0（未知）——估小会被服务端按 remote_count 提前判完成而截断数据。
      const first = await load(1)
      totalRecords =
        platform === "LUOGU" ? first.remoteCount : first.hasNext ? 0 : first.records.length
      return totalRecords
    },
    async fetchPage(page: number): Promise<PluginPageSlice> {
      const slice = await load(page)
      return { records: slice.records, hasNext: slice.hasNext }
    },
    prefetch(page: number) {
      // 在途抓取 ≤1：已有在途/已缓存就什么都不做（在途 1 抓取 + 1 上报 = 2）。
      if (pending.size > 0) return
      if (page < 1 || page > maxPages) return
      if (cache.has(page)) return
      void load(page).catch(() => {})
    },
    reset() {
      // restart 后内容已变：缓存与在途结果全部作废（代次 +1，旧结果返回时不再写缓存）。
      // 在途请求无法 abort，但它与随后的新抓取各占 1 个槽位，仍不超过「2 个在途请求」。
      generation += 1
      cache.clear()
      pending.clear()
    },
  }
}
