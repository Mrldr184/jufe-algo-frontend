// =============================================================================
// packages/userscript/src/ojpages/atcoder/source.ts — AtCoder 逻辑分页数据源
//
// 职责：远程读历史页 + 逐场提交页，把多场记录拼成顺序流并按每页上限切成逻辑页；支持预取/重置/重试。
// 不负责：账号发现（discover.ts）、单页解析（submissions.ts/profile.ts）、同步状态机（sync.ts）。
// 依赖：protocol 每页上限、urls、atcoder/page/profile/submissions、source-options。
// 约束：只请求 https://atcoder.jp 固定模板 URL；空页视为该场结束，remote_count 报 0（未知）
//       由 has_next 收尾；在途抓取 ≤1，瞬时错误退避最多 3 次，风控/登录/账号不符不重试。
// =============================================================================
import { PLUGIN_LIMITS } from "../../../../oj-protocol/src"
import { PLUGIN_PER_PAGE_LIMITS, type PluginSyncRecord } from "../../protocol"
import type { PluginPageSlice, PluginPageSource } from "../../sync"
import { safeDecodeUriComponent } from "../html"
import { OjPageError } from "../types"
import { assertOjOrigin } from "../urls"
import {
  PLUGIN_PAGE_FETCH_RETRIES,
  PLUGIN_PAGE_RETRY_BASE_MS,
  defaultRetrySleep,
  isTransientFetchError,
  type OjPageSourceOptions,
} from "../source-options"
import {
  atCoderChallengeError,
  atCoderLoginError,
  isAtCoderChallenge,
  isAtCoderLoginPage,
} from "./page"
import { parseAtCoderHistoryContests } from "./profile"
import { parseAtCoderSubmissionsPage } from "./submissions"
import { buildAtCoderHistoryUrl, buildAtCoderSubmissionsUrl } from "./urls"

export function createAtCoderOjPageSource(options: OjPageSourceOptions): PluginPageSource {
  const origin = assertOjOrigin("ATCODER", options.origin)
  const account = options.account.trim()
  if (!account) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。")
  }
  const perPage = options.perPage ?? PLUGIN_PER_PAGE_LIMITS.ATCODER
  const maxPages = PLUGIN_LIMITS.ATCODER.maxPages
  const retrySleep = options.retrySleep ?? defaultRetrySleep

  interface AtCoderSourceState {
    contests: string[] | null
    contestIndex: number
    currentContest: string | null
    contestPage: number
    buffer: PluginSyncRecord[]
    seenIds: Set<string>
    exhausted: boolean
  }
  const freshState = (): AtCoderSourceState => ({
    contests: null,
    contestIndex: 0,
    currentContest: null,
    contestPage: 1,
    buffer: [],
    seenIds: new Set(),
    exhausted: false,
  })
  let state = freshState()
  let generation = 0
  let queue: Promise<void> = Promise.resolve()
  const pages = new Map<number, PluginPageSlice>()
  const pending = new Map<number, Promise<PluginPageSlice>>()

  const stale = (): OjPageError =>
    new OjPageError("PAGE_UNAVAILABLE", "AtCoder 提交页抓取已重置，请重试。")

  const fetchHtmlOnce = async (url: string): Promise<{ html: string; finalUrl: string }> => {
    const response = await options.fetchPage(url)
    const html = response.text
    if (isAtCoderChallenge(html)) throw atCoderChallengeError()
    const finalUrl = response.url || url
    let parsed: URL | undefined
    try {
      parsed = new URL(finalUrl)
    } catch {
      parsed = undefined
    }
    if (parsed) {
      if (parsed.origin !== "https://atcoder.jp") {
        throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面跳转到了非预期站点，已停止同步。")
      }
      const path = parsed.pathname.replace(/\/+$/, "") || "/"
      if (path === "/login" || path.startsWith("/login/")) throw atCoderLoginError()
    }
    if (isAtCoderLoginPage(html)) throw atCoderLoginError()
    if (response.status === 401 || response.status === 403) {
      throw new OjPageError(
        "LOGIN_REQUIRED",
        "AtCoder 登录态已失效或访问被拒绝，请重新登录后再同步。",
      )
    }
    if (response.status === 404) {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 记录页暂时不可用，请稍后重试。")
    }
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError(
        "PAGE_UNAVAILABLE",
        "AtCoder 记录页返回 HTTP " + response.status + "，请稍后重试。",
      )
    }
    return { html, finalUrl }
  }

  const fetchHtmlWithRetry = async (url: string): Promise<{ html: string; finalUrl: string }> => {
    let retries = 0
    for (;;) {
      try {
        return await fetchHtmlOnce(url)
      } catch (error) {
        if (!isTransientFetchError(error) || retries >= PLUGIN_PAGE_FETCH_RETRIES) throw error
        retries += 1
        await retrySleep(PLUGIN_PAGE_RETRY_BASE_MS * 2 ** (retries - 1))
      }
    }
  }

  const assertGeneration = (gen: number): void => {
    if (gen !== generation) throw stale()
  }

  const loadContests = async (currentState: AtCoderSourceState, gen: number): Promise<string[]> => {
    if (currentState.contests !== null) return currentState.contests
    const url = buildAtCoderHistoryUrl(origin, account)
    const { html, finalUrl } = await fetchHtmlWithRetry(url)
    assertGeneration(gen)
    let parsedFinal: URL | undefined
    try {
      parsedFinal = new URL(finalUrl)
    } catch {
      parsedFinal = undefined
    }
    if (parsedFinal) {
      const expectedPath = "/users/" + encodeURIComponent(account) + "/history"
      if (safeDecodeUriComponent(parsedFinal.pathname.replace(/\/+$/, "")) !== expectedPath) {
        throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 历史页跳转到了非预期地址，已停止同步。")
      }
    }
    const contests = parseAtCoderHistoryContests(html)
    assertGeneration(gen)
    currentState.contests = contests
    return contests
  }

  const fetchNextRawBatch = async (
    currentState: AtCoderSourceState,
    gen: number,
  ): Promise<PluginSyncRecord[]> => {
    const contests = await loadContests(currentState, gen)
    assertGeneration(gen)
    while (currentState.contestIndex < contests.length) {
      const contest = contests[currentState.contestIndex]!
      if (currentState.currentContest !== contest) {
        currentState.currentContest = contest
        currentState.contestPage = 1
      }
      const page = currentState.contestPage
      const url = buildAtCoderSubmissionsUrl(origin, contest, account, page)
      const { html, finalUrl } = await fetchHtmlWithRetry(url)
      assertGeneration(gen)
      const parsed = parseAtCoderSubmissionsPage(html, {
        expectedUsername: account,
        contest,
        page,
        requestedUrl: url,
        finalUrl,
      })
      assertGeneration(gen)
      if (parsed.records.length === 0) {
        // 空页（含“没有提交”提示）按该 contest 结束处理，避免陈旧分页链接把同步卡死。
        currentState.contestIndex += 1
        currentState.currentContest = null
        currentState.contestPage = 1
        if (currentState.contestIndex >= contests.length) currentState.exhausted = true
        continue
      }
      if (parsed.hasNext) {
        currentState.contestPage = page + 1
      } else {
        currentState.contestIndex += 1
        currentState.currentContest = null
        currentState.contestPage = 1
        if (currentState.contestIndex >= contests.length) currentState.exhausted = true
      }
      return parsed.records
    }
    currentState.exhausted = true
    return []
  }

  const generateLogicalPage = async (
    currentState: AtCoderSourceState,
    gen: number,
  ): Promise<PluginPageSlice> => {
    const records: PluginSyncRecord[] = []
    while (records.length < perPage) {
      if (currentState.buffer.length > 0) {
        records.push(currentState.buffer.shift()!)
        continue
      }
      if (currentState.exhausted) break
      const raw = await fetchNextRawBatch(currentState, gen)
      assertGeneration(gen)
      for (const record of raw) {
        if (currentState.seenIds.has(record.external_submit_id)) continue
        currentState.seenIds.add(record.external_submit_id)
        currentState.buffer.push(record)
      }
    }
    const hasNext =
      records.length > 0 && (currentState.buffer.length > 0 || !currentState.exhausted)
    return { records, hasNext }
  }

  const load = (page: number): Promise<PluginPageSlice> => {
    const cached = pages.get(page)
    if (cached) return Promise.resolve(cached)
    const inFlight = pending.get(page)
    if (inFlight) return inFlight
    const gen = generation
    const stateForGen = state
    const previous = queue
    const task = previous
      .catch(() => undefined)
      .then(async () => {
        assertGeneration(gen)
        // 暂停续传/瞬时错误重试会新建 source 并直接从 expected_page>1 开始：
        // 顺序重建 1..page 的逻辑页并缓存，不跳过、不重复抓取，再返回目标页。
        while (pages.size < page) {
          const nextPage = pages.size + 1
          const slice = await generateLogicalPage(stateForGen, gen)
          assertGeneration(gen)
          pages.set(nextPage, slice)
          if (slice.records.length === 0 && !slice.hasNext) {
            // 远端已经没有更多记录：剩余请求页用空页占位，交回执/上层判定，不在这里死循环。
            while (pages.size < page) {
              pages.set(pages.size + 1, { records: [], hasNext: false })
            }
          }
        }
        return pages.get(page)!
      })
    const wrapped = task.then(
      (slice) => {
        if (pending.get(page) === wrapped) pending.delete(page)
        return slice
      },
      (error) => {
        if (pending.get(page) === wrapped) pending.delete(page)
        throw error
      },
    )
    pending.set(page, wrapped)
    queue = wrapped.then(
      () => undefined,
      () => undefined,
    )
    return wrapped
  }

  return {
    platform: "ATCODER",
    perPage,
    async remoteCount() {
      // AtCoder 需汇总多个 contest 才有总量：按未知(0)上报，由逐页 has_next 收尾。
      return 0
    },
    async fetchPage(page: number): Promise<PluginPageSlice> {
      if (!Number.isInteger(page) || page < 1 || page > maxPages) {
        throw new OjPageError(
          "PAGE_LIMIT",
          "AtCoder 提交记录超过单次同步页数上限（" + maxPages + " 页），本次已停止。",
        )
      }
      return load(page)
    },
    prefetch(page: number) {
      if (!Number.isInteger(page) || page < 1 || page > maxPages) return
      if (page > pages.size + 1) return
      if (pages.has(page) || pending.has(page)) return
      void load(page).catch(() => {})
    },
    reset() {
      generation += 1
      state = freshState()
      pages.clear()
      pending.clear()
      queue = Promise.resolve()
    },
  }
}
