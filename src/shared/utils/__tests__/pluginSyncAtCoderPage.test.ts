/**
 * AtCoder 浏览器插件页面解析与逻辑分页（fixture：公开已知模板 + 容错语义锚点）。
 */
import { describe, expect, it, vi } from "vitest"
import {
  OjPageError,
  atcoderTimeToIso,
  atcoderVerdictFromText,
  buildAtCoderHistoryUrl,
  buildAtCoderSubmissionsUrl,
  createOjPageSource,
  discoverOjAccount,
  parseAtCoderCurrentUsername,
  parseAtCoderHistoryContests,
  parseAtCoderSubmissionsPage,
} from "../../../../packages/userscript/src/ojpages"
import { runSync } from "../../../../packages/userscript/src/sync"
import type { PluginClient } from "../../../../packages/userscript/src/protocol"

const errorCodeOf = (fn: () => unknown): string | undefined => {
  try {
    fn()
  } catch (error) {
    return error instanceof OjPageError ? error.code : "NOT_OJ_ERROR"
  }
  return undefined
}

const errorCodeAsync = async (promise: Promise<unknown>): Promise<string | undefined> => {
  try {
    await promise
  } catch (error) {
    return error instanceof OjPageError ? error.code : "NOT_OJ_ERROR"
  }
  return undefined
}

const labelFor = (verdict: string) => {
  if (verdict === "AC") return '<span class="label label-success">AC</span>'
  if (verdict === "WA" || verdict === "TLE" || verdict === "MLE" || verdict === "RE") {
    return '<span class="label label-warning">' + verdict + "</span>"
  }
  return '<span class="label label-default">' + verdict + "</span>"
}

interface RowOptions {
  id?: string | null
  user?: string
  contest?: string
  task?: string
  label?: string
  verdict?: string
  verdictHtml?: string
  language?: string
  timeText?: string
  timeHtml?: string
}

const atCoderRow = (options: RowOptions = {}) => {
  const id = options.id === undefined ? "123456" : options.id
  const user = options.user ?? "alice"
  const contest = options.contest ?? "abc001"
  const task = options.task ?? "abc001_a"
  const label = options.label ?? "A - Placing Marbles"
  const language = options.language ?? "C++ (GCC 12.2.0)"
  const verdictHtml = options.verdictHtml ?? labelFor(options.verdict ?? "AC")
  const timeText = options.timeText ?? "2024-05-01 12:34:56+0900"
  const timeHtml = options.timeHtml ?? '<time class="fixtime fixtime-full">' + timeText + "</time>"
  const languageCell =
    id === null
      ? language
      : '<a href="/contests/' + contest + "/submissions/" + id + '">' + language + "</a>"
  const detailCell =
    id === null ? "" : '<a href="/contests/' + contest + "/submissions/" + id + '">Detail</a>'
  return (
    "<tr>" +
    '<td class="text-center no-sort">' +
    timeHtml +
    "</td>" +
    '<td class="text-center no-sort"><a href="/contests/' +
    contest +
    "/tasks/" +
    task +
    '">' +
    label +
    "</a></td>" +
    '<td class="text-center no-sort"><a href="/users/' +
    user +
    '">' +
    user +
    "</a></td>" +
    '<td class="text-center no-sort">' +
    languageCell +
    "</td>" +
    '<td class="text-center no-sort">100</td>' +
    '<td class="text-center no-sort">123 B</td>' +
    '<td class="text-center no-sort">' +
    verdictHtml +
    "</td>" +
    '<td class="text-center no-sort">5 ms</td>' +
    '<td class="text-center no-sort">3704 KB</td>' +
    '<td class="text-center no-sort">' +
    detailCell +
    "</td>" +
    "</tr>"
  )
}

const HEADER =
  "<thead><tr>" +
  "<th>Submission Time</th><th>Task</th><th>User</th><th>Language</th>" +
  "<th>Score</th><th>Code Size</th><th>Status</th><th>Exec Time</th><th>Memory</th><th>Detail</th>" +
  "</tr></thead>"

const submissionsPage = (options: {
  rows: string[]
  contest?: string
  user?: string
  nextPage?: number
  header?: boolean
  title?: string
}) => {
  const contest = options.contest ?? "abc001"
  const user = options.user ?? "alice"
  const pagination =
    options.nextPage !== undefined
      ? '<ul class="pagination"><li><a href="/contests/' +
        contest +
        "/submissions?f.User=" +
        user +
        "&amp;page=" +
        options.nextPage +
        '">' +
        options.nextPage +
        "</a></li></ul>"
      : ""
  return (
    "<!doctype html><html><head><title>" +
    (options.title ?? "提出一覧 - AtCoder") +
    "</title></head><body>" +
    '<table class="table table-bordered table-striped">' +
    (options.header === false ? "" : HEADER) +
    "<tbody>" +
    options.rows.join("") +
    "</tbody></table>" +
    pagination +
    "</body></html>"
  )
}

const historyPage = (contests: string[], user = "alice") => {
  const anchors = contests
    .map(
      (contest) =>
        '<tr><td><a href="/contests/' +
        contest +
        '">' +
        contest +
        '</a></td><td><a href="/contests/' +
        contest +
        "/submissions?f.User=" +
        user +
        '">submissions</a></td></tr>',
    )
    .join("")
  return (
    "<!doctype html><html><head><title>" +
    user +
    " - AtCoder</title></head><body>" +
    '<table class="table"><tbody>' +
    anchors +
    '<tr><td><a href="/contests/archive">Archive</a></td></tr>' +
    '<tr><td><a href="https://evil.example/contests/fake">external</a></td></tr>' +
    '<tr><td><a href="/contests/abc001/tasks/abc001_a">task link</a></td></tr>' +
    "</tbody></table></body></html>"
  )
}

const atCoderLoggedInPage = (
  options: {
    navUser?: string
    bodyUsers?: string[]
    loggedIn?: boolean
  } = {},
) => {
  const navUser = options.navUser ?? "alice"
  const bodyUsers = options.bodyUsers ?? ["problemAuthor", "other"]
  const nav =
    options.loggedIn === false
      ? '<nav class="navbar navbar-default"><ul class="nav navbar-nav navbar-right"><li><a href="/login">ログイン</a></li></ul></nav>'
      : '<nav class="navbar navbar-default"><ul class="nav navbar-nav navbar-right"><li class="dropdown"><a href="#" class="dropdown-toggle"><span>' +
        navUser +
        '</span></a><ul class="dropdown-menu"><li><a href="/users/' +
        navUser +
        '"><span>' +
        navUser +
        '</span></a></li><li><a href="/settings">Settings</a></li><li><a href="/logout">Logout</a></li></ul></li></ul></nav>'
  return (
    "<!doctype html><html><head><title>AtCoder</title></head><body>" +
    nav +
    "<main><p>Problem statement</p>" +
    bodyUsers.map((name) => '<a href="/users/' + name + '">' + name + "</a>").join(" ") +
    "</main></body></html>"
  )
}

const atCoderLoginHtml =
  '<!doctype html><html><head><title>ログイン - AtCoder</title></head><body><form action="/login" method="post"><input name="username"><input name="password" type="password"></form></body></html>'

describe("ojpages：AtCoder 当前用户与历史页", () => {
  it("当前用户只认导航/下拉里的 /users/<name>，避开题面里的其他用户链接", () => {
    expect(parseAtCoderCurrentUsername(atCoderLoggedInPage())).toBe("alice")
    expect(
      parseAtCoderCurrentUsername(
        atCoderLoggedInPage({ navUser: "snuke", bodyUsers: ["alice", "bob"] }),
      ),
    ).toBe("snuke")
    const settingsMenu =
      '<html><body><div class="dropdown-menu"><a href="/users/chokudai">chokudai</a></div><main><a href="/users/other">other</a></main></body></html>'
    expect(parseAtCoderCurrentUsername(settingsMenu)).toBe("chokudai")
    const noNavUser =
      '<html><body><nav><a href="/login">Login</a></nav><main><a href="/users/problemAuthor">problemAuthor</a></main></body></html>'
    expect(errorCodeOf(() => parseAtCoderCurrentUsername(noNavUser))).toBe("LOGIN_REQUIRED")
    expect(errorCodeOf(() => parseAtCoderCurrentUsername(atCoderLoginHtml))).toBe("LOGIN_REQUIRED")
    expect(errorCodeOf(() => parseAtCoderCurrentUsername("<html>Just a moment...</html>"))).toBe(
      "CHALLENGE",
    )
  })

  it("历史页解析：按出现顺序去重，取 /contests/<id> 与 /submissions 链接，排除 archive/外站/子路径", () => {
    const html =
      '<a href="/contests/abc001">abc001</a>' +
      '<a href="/contests/abc002/submissions?f.User=alice">abc002</a>' +
      '<a href="https://atcoder.jp/contests/abc001">dup</a>' +
      '<a href="/contests/abc003/submissions?f.User=alice&amp;page=2">abc003</a>' +
      '<a href="/contests/archive">archive</a>' +
      '<a href="/contests/archive/submissions">archive2</a>' +
      '<a href="https://evil.example/contests/evil">external</a>' +
      '<a href="/contests/abc004/tasks/abc004_a">task</a>' +
      '<a href="/contests/abc005/standings">standings</a>'
    expect(parseAtCoderHistoryContests(html)).toEqual(["abc001", "abc002", "abc003"])
    expect(parseAtCoderHistoryContests(historyPage(["abc099", "abc100"]))).toEqual([
      "abc099",
      "abc100",
    ])
    expect(errorCodeOf(() => parseAtCoderHistoryContests(atCoderLoginHtml))).toBe("LOGIN_REQUIRED")
    expect(errorCodeOf(() => parseAtCoderHistoryContests("<html>Just a moment...</html>"))).toBe(
      "CHALLENGE",
    )
  })

  it("discoverOjAccount：当前页有登录导航直接用；公开题面/登录页再 fetch 首页；找不到抛 LOGIN_REQUIRED", async () => {
    const fetcher = vi.fn(async (url: string) => ({
      url,
      status: 200,
      text: atCoderLoggedInPage(),
    }))
    await expect(
      discoverOjAccount({
        platform: "ATCODER",
        origin: "https://atcoder.jp",
        fetchPage: fetcher,
        currentPageHtml: atCoderLoggedInPage({ navUser: "snuke" }),
      }),
    ).resolves.toBe("snuke")
    expect(fetcher).not.toHaveBeenCalled()

    const publicProblemPage =
      '<html><body><nav><a href="/login">Login</a></nav><main><a href="/users/problemAuthor">author</a></main></body></html>'
    await expect(
      discoverOjAccount({
        platform: "ATCODER",
        origin: "https://atcoder.jp",
        fetchPage: fetcher,
        currentPageHtml: publicProblemPage,
      }),
    ).resolves.toBe("alice")
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith("https://atcoder.jp/")

    const loggedOut = vi.fn(async (_url: string) => ({
      url: "https://atcoder.jp/login",
      status: 200,
      text: atCoderLoginHtml,
    }))
    await expect(
      discoverOjAccount({
        platform: "ATCODER",
        origin: "https://atcoder.jp",
        fetchPage: loggedOut,
        currentPageHtml: atCoderLoginHtml,
      }),
    ).rejects.toMatchObject({ code: "LOGIN_REQUIRED" })

    const challenge = vi.fn(async (url: string) => ({
      url,
      status: 403,
      text: "<html>Just a moment... challenge-platform</html>",
    }))
    await expect(
      discoverOjAccount({
        platform: "ATCODER",
        origin: "https://atcoder.jp",
        fetchPage: challenge,
        currentPageHtml: "<html>Just a moment...</html>",
      }),
    ).rejects.toMatchObject({ code: "CHALLENGE" })
    expect(challenge).not.toHaveBeenCalled()
  })
})

describe("ojpages：AtCoder 提交页解析", () => {
  it("表头语义解析：提交号/题号/题名/AC/语言原文/时间 UTC", () => {
    const page = parseAtCoderSubmissionsPage(
      submissionsPage({ rows: [atCoderRow()], nextPage: 2 }),
      { expectedUsername: "alice", contest: "abc001" },
    )
    expect(page.hasNext).toBe(true)
    expect(page.records[0]).toEqual({
      external_submit_id: "123456",
      problem_key: "abc001_a",
      problem_name: "A - Placing Marbles",
      verdict: "AC",
      language: "C++ (GCC 12.2.0)",
      submitted_at: "2024-05-01T03:34:56.000Z",
    })
  })

  it("判题映射：label-success/常见状态文本；WJ/未知待测归 UNKNOWN 且不丢行", () => {
    const cases: Array<[string, string]> = [
      ["AC", "AC"],
      ["WA", "WRONG_ANSWER"],
      ["TLE", "TIME_LIMIT_EXCEEDED"],
      ["MLE", "MEMORY_LIMIT_EXCEEDED"],
      ["RE", "RUNTIME_ERROR"],
      ["CE", "COMPILE_ERROR"],
      ["OLE", "OUTPUT_LIMIT_EXCEEDED"],
      ["PE", "PRESENTATION_ERROR"],
      ["WJ", "UNKNOWN"],
    ]
    cases.forEach(([text, expected], index) => {
      const page = parseAtCoderSubmissionsPage(
        submissionsPage({ rows: [atCoderRow({ id: String(1000 + index), verdict: text })] }),
        { expectedUsername: "alice", contest: "abc001" },
      )
      expect(page.records[0]?.verdict, "verdict=" + text).toBe(expected)
    })
    expect(
      parseAtCoderSubmissionsPage(
        submissionsPage({
          rows: [
            atCoderRow({
              verdictHtml: '<span class="label label-success">通過</span>',
              language: "PyPy3 (7.3.0)",
            }),
          ],
        }),
        { expectedUsername: "alice", contest: "abc001" },
      ).records[0]?.verdict,
    ).toBe("AC")
    expect(atcoderVerdictFromText("time limit exceeded")).toBe("TIME_LIMIT_EXCEEDED")
    expect(atcoderVerdictFromText("??")).toBe("UNKNOWN")
  })

  it("无表头也能按行内链接识别语言/判题/时间；<time datetime> 与各时区写法可用", () => {
    const page = parseAtCoderSubmissionsPage(
      submissionsPage({
        header: false,
        rows: [
          atCoderRow({
            id: "2001",
            language: "Rust (1.70.0)",
            verdict: "WA",
            timeHtml: '<time datetime="2024-05-01T12:34:56+09:00"></time>',
          }),
        ],
      }),
      { expectedUsername: "alice", contest: "abc001" },
    )
    expect(page.records[0]).toMatchObject({
      external_submit_id: "2001",
      verdict: "WRONG_ANSWER",
      language: "Rust (1.70.0)",
      submitted_at: "2024-05-01T03:34:56.000Z",
    })

    expect(atcoderTimeToIso("2024-05-01 12:34:56+0900")).toBe("2024-05-01T03:34:56.000Z")
    expect(atcoderTimeToIso("2024-05-01 12:34:56+09:00")).toBe("2024-05-01T03:34:56.000Z")
    expect(atcoderTimeToIso("2024-05-01T12:34:56+09:00")).toBe("2024-05-01T03:34:56.000Z")
    expect(atcoderTimeToIso("2024-05-01T03:34:56Z")).toBe("2024-05-01T03:34:56.000Z")
    expect(atcoderTimeToIso("2024-05-01 12:34:56")).toBe("2024-05-01T03:34:56.000Z")
    expect(atcoderTimeToIso("2024-02-30 12:34:56+0900")).toBeUndefined()
    expect(atcoderTimeToIso("not-a-time")).toBeUndefined()
  })

  it("无数字提交号：按 contest+task+时间+页内同元组序号生成稳定唯一 id（≤64）", () => {
    const rows = [
      atCoderRow({ id: null }),
      atCoderRow({ id: null }),
      atCoderRow({ id: null, timeText: "2024-05-01 12:35:01+0900" }),
    ]
    const html = submissionsPage({ rows })
    const first = parseAtCoderSubmissionsPage(html, {
      expectedUsername: "alice",
      contest: "abc001",
    })
    const replay = parseAtCoderSubmissionsPage(html, {
      expectedUsername: "alice",
      contest: "abc001",
    })
    expect(first.records).toHaveLength(3)
    expect(first.records.map((record) => record.external_submit_id)).toEqual(
      replay.records.map((record) => record.external_submit_id),
    )
    const ids = first.records.map((record) => record.external_submit_id)
    expect(new Set(ids).size).toBe(3)
    for (const id of ids) {
      expect(id).toContain("abc001")
      expect(id).toContain("abc001_a")
      expect(id.length).toBeLessThanOrEqual(64)
    }
    const longContest = "a".repeat(40)
    const longTask = "b".repeat(30)
    const longHtml = submissionsPage({
      rows: [
        atCoderRow({ id: null, contest: longContest, task: longTask }),
        atCoderRow({ id: null, contest: longContest, task: longTask }),
      ],
    })
    const long = parseAtCoderSubmissionsPage(longHtml, {
      expectedUsername: "alice",
      contest: longContest,
    })
    expect(long.records).toHaveLength(2)
    const longIds = long.records.map((record) => record.external_submit_id)
    expect(new Set(longIds).size).toBe(2)
    for (const id of longIds) expect(id.length).toBeLessThanOrEqual(64)
  })

  it("空页正常返回空；账号不符/缺字段/登录页/挑战页明确抛错", () => {
    const empty = parseAtCoderSubmissionsPage(submissionsPage({ rows: [] }), {
      expectedUsername: "alice",
      contest: "abc001",
    })
    expect(empty).toEqual({ records: [], hasNext: false })
    const emptyMessage = parseAtCoderSubmissionsPage(
      submissionsPage({ rows: ['<tr><td colspan="10">No submissions</td></tr>'] }),
      { expectedUsername: "alice", contest: "abc001" },
    )
    expect(emptyMessage).toEqual({ records: [], hasNext: false })

    expect(
      errorCodeOf(() =>
        parseAtCoderSubmissionsPage(submissionsPage({ rows: [atCoderRow({ user: "bob" })] }), {
          expectedUsername: "alice",
          contest: "abc001",
        }),
      ),
    ).toBe("ACCOUNT_MISMATCH")
    expect(
      errorCodeOf(() =>
        parseAtCoderSubmissionsPage(atCoderLoginHtml, {
          expectedUsername: "alice",
          contest: "abc001",
        }),
      ),
    ).toBe("LOGIN_REQUIRED")
    expect(
      errorCodeOf(() =>
        parseAtCoderSubmissionsPage("<html>Just a moment... cf-chl-</html>", {
          expectedUsername: "alice",
          contest: "abc001",
        }),
      ),
    ).toBe("CHALLENGE")
    const missingTime = submissionsPage({
      rows: [atCoderRow({ timeHtml: "<span>not-a-time</span>" })],
    })
    expect(
      errorCodeOf(() =>
        parseAtCoderSubmissionsPage(missingTime, { expectedUsername: "alice", contest: "abc001" }),
      ),
    ).toBe("LAYOUT_CHANGED")
    const missingVerdict = submissionsPage({
      rows: [atCoderRow({ verdictHtml: "<span>???</span>" })],
    })
    expect(
      errorCodeOf(() =>
        parseAtCoderSubmissionsPage(missingVerdict, {
          expectedUsername: "alice",
          contest: "abc001",
        }),
      ),
    ).toBe("LAYOUT_CHANGED")
  })

  it("URL 校验 origin/path/page/f.User，固定模板构造", () => {
    const html = submissionsPage({ rows: [atCoderRow()] })
    const options = { expectedUsername: "alice", contest: "abc001", page: 1 }
    expect(
      parseAtCoderSubmissionsPage(html, {
        ...options,
        requestedUrl: buildAtCoderSubmissionsUrl("https://atcoder.jp", "abc001", "alice", 1),
        finalUrl: "https://atcoder.jp/contests/abc001/submissions?f.User=alice",
      }).records,
    ).toHaveLength(1)
    expect(buildAtCoderHistoryUrl("https://atcoder.jp", "alice")).toBe(
      "https://atcoder.jp/users/alice/history",
    )
    expect(buildAtCoderSubmissionsUrl("https://atcoder.jp", "abc001", "alice", 2)).toBe(
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice&page=2",
    )
    expect(() => buildAtCoderHistoryUrl("https://evil.example", "alice")).toThrow(OjPageError)

    const bad = (finalUrl: string, extra: { page?: number } = {}) =>
      errorCodeOf(() => parseAtCoderSubmissionsPage(html, { ...options, ...extra, finalUrl }))
    expect(bad("https://evil.example/contests/abc001/submissions?f.User=alice")).toBe(
      "PAGE_UNAVAILABLE",
    )
    expect(bad("https://atcoder.jp/contests/abc002/submissions?f.User=alice")).toBe(
      "PAGE_UNAVAILABLE",
    )
    expect(bad("https://atcoder.jp/login?f.User=alice")).toBe("LOGIN_REQUIRED")
    expect(bad("https://atcoder.jp/contests/abc001/submissions?f.User=alice&page=2")).toBe(
      "PAGE_UNAVAILABLE",
    )
    expect(bad("https://atcoder.jp/contests/abc001/submissions?f.User=bob")).toBe(
      "ACCOUNT_MISMATCH",
    )
    expect(bad("https://atcoder.jp/contests/abc001/submissions")).toBe("ACCOUNT_MISMATCH")
  })
})

describe("ojpages：AtCoder 逻辑分页数据源", () => {
  it("多 contest 分片成逻辑页（每页 ≤perPage），跨 contest/翻页按顺序，默认 perPage=100", async () => {
    const calls: string[] = []
    const fetcher = vi.fn(async (url: string) => {
      calls.push(url)
      const parsed = new URL(url)
      if (parsed.pathname === "/users/alice/history") {
        return { url, status: 200, text: historyPage(["abc001", "abc002", "abc003"]) }
      }
      if (parsed.pathname === "/contests/abc001/submissions") {
        const page = parsed.searchParams.get("page") ?? "1"
        if (page === "1") {
          return {
            url,
            status: 200,
            text: submissionsPage({
              contest: "abc001",
              rows: [
                atCoderRow({ id: "11", contest: "abc001" }),
                atCoderRow({ id: "12", contest: "abc001" }),
              ],
              nextPage: 2,
            }),
          }
        }
        return {
          url,
          status: 200,
          text: submissionsPage({
            contest: "abc001",
            rows: [atCoderRow({ id: "13", contest: "abc001" })],
          }),
        }
      }
      if (parsed.pathname === "/contests/abc002/submissions") {
        return {
          url,
          status: 200,
          text: submissionsPage({
            contest: "abc002",
            rows: [
              atCoderRow({ id: "21", contest: "abc002", task: "abc002_a" }),
              atCoderRow({ id: "22", contest: "abc002", task: "abc002_a" }),
              atCoderRow({ id: "23", contest: "abc002", task: "abc002_b" }),
            ],
          }),
        }
      }
      if (parsed.pathname === "/contests/abc003/submissions") {
        return {
          url,
          status: 200,
          text: submissionsPage({
            contest: "abc003",
            rows: [atCoderRow({ id: "31", contest: "abc003", task: "abc003_a" })],
          }),
        }
      }
      throw new Error("unexpected AtCoder URL " + url)
    })
    const defaultSource = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fetcher,
    })
    expect(defaultSource.platform).toBe("ATCODER")
    expect(defaultSource.perPage).toBe(100)

    const source = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fetcher,
      perPage: 3,
    })
    await expect(source.remoteCount()).resolves.toBe(0)
    expect(fetcher).not.toHaveBeenCalled()

    const first = await source.fetchPage(1)
    expect(first.records.map((record) => record.external_submit_id)).toEqual(["11", "12", "13"])
    expect(first.records.every((record) => record.submitted_at)).toBeTruthy()
    expect(first.records.length).toBeLessThanOrEqual(3)
    expect(first.hasNext).toBe(true)

    const second = await source.fetchPage(2)
    expect(second.records.map((record) => record.external_submit_id)).toEqual(["21", "22", "23"])
    expect(second.records[2]).toMatchObject({
      problem_key: "abc002_b",
      language: "C++ (GCC 12.2.0)",
    })
    expect(second.hasNext).toBe(true)

    const third = await source.fetchPage(3)
    expect(third.records.map((record) => record.external_submit_id)).toEqual(["31"])
    expect(third.hasNext).toBe(false)

    // 第 1 页再次读取走缓存，不重新抓取
    const countBefore = fetcher.mock.calls.length
    const cached = await source.fetchPage(1)
    expect(cached.records).toHaveLength(3)
    expect(fetcher.mock.calls.length).toBe(countBefore)

    expect(calls).toContain("https://atcoder.jp/contests/abc001/submissions?f.User=alice&page=2")
    expect(calls).toContain("https://atcoder.jp/contests/abc002/submissions?f.User=alice")
  })

  it("空历史/空提交页正常返回空且 hasNext=false", async () => {
    const emptyHistory = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: async (url) => ({
        url,
        status: 200,
        text: url.endsWith("/history") ? historyPage([]) : submissionsPage({ rows: [] }),
      }),
      perPage: 3,
    })
    await expect(emptyHistory.fetchPage(1)).resolves.toEqual({ records: [], hasNext: false })

    const emptyContest = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: async (url) => ({
        url,
        status: 200,
        text: url.endsWith("/history")
          ? historyPage(["abc001"])
          : submissionsPage({ contest: "abc001", rows: [] }),
      }),
      perPage: 3,
    })
    await expect(emptyContest.fetchPage(1)).resolves.toEqual({ records: [], hasNext: false })
  })

  it("prefetch 与 fetchPage 复用同一在途任务；reset 丢弃旧结果并重新从历史页开始", async () => {
    let historyCalls = 0
    const fetcher = vi.fn(async (url: string) => {
      const parsed = new URL(url)
      if (parsed.pathname === "/users/alice/history") {
        historyCalls += 1
        return { url, status: 200, text: historyPage(["abc001", "abc002"]) }
      }
      if (parsed.pathname === "/contests/abc001/submissions") {
        return {
          url,
          status: 200,
          text: submissionsPage({
            contest: "abc001",
            rows: [atCoderRow({ id: "11" }), atCoderRow({ id: "12" })],
            nextPage: 2,
          }),
        }
      }
      if (parsed.pathname === "/contests/abc002/submissions") {
        return {
          url,
          status: 200,
          text: submissionsPage({
            contest: "abc002",
            rows: [atCoderRow({ id: "21", contest: "abc002", task: "abc002_a" })],
          }),
        }
      }
      throw new Error("unexpected " + url)
    })
    const source = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fetcher,
      perPage: 2,
    })
    source.prefetch?.(1)
    source.prefetch?.(1)
    const first = await source.fetchPage(1)
    expect(first.records.map((record) => record.external_submit_id)).toEqual(["11", "12"])
    expect(first.hasNext).toBe(true)
    expect(historyCalls).toBe(1)

    source.prefetch?.(2)
    source.reset?.()
    const restarted = await source.fetchPage(1)
    expect(restarted.records.map((record) => record.external_submit_id)).toEqual(["11", "12"])
    expect(historyCalls).toBe(2)
  })

  it("单页瞬时 5xx 退避重试；登录跳转/403/挑战/账号不符不重试", async () => {
    const delays: number[] = []
    let attempts = 0
    let submissionAttempts = 0
    const transient = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      perPage: 100,
      retrySleep: async (milliseconds) => {
        delays.push(milliseconds)
      },
      fetchPage: async (url) => {
        attempts += 1
        if (url.endsWith("/history")) {
          return { url, status: 200, text: historyPage(["abc001"]) }
        }
        submissionAttempts += 1
        if (submissionAttempts <= 2) return { url, status: 503, text: "" }
        return {
          url,
          status: 200,
          text: submissionsPage({ rows: [atCoderRow({ id: "11" })] }),
        }
      },
    })
    const slice = await transient.fetchPage(1)
    expect(slice.records.map((record) => record.external_submit_id)).toEqual(["11"])
    expect(submissionAttempts).toBe(3)
    expect(attempts).toBe(4)
    expect(delays).toEqual([500, 1000])

    for (const scenario of [
      {
        code: "LOGIN_REQUIRED",
        url: "https://atcoder.jp/login",
        status: 200,
        text: atCoderLoginHtml,
      },
      {
        code: "LOGIN_REQUIRED",
        url: "https://atcoder.jp/users/alice/history",
        status: 403,
        text: "<html>Forbidden</html>",
      },
      {
        code: "CHALLENGE",
        url: "https://atcoder.jp/users/alice/history",
        status: 403,
        text: "<html>Just a moment... challenge-platform</html>",
      },
    ]) {
      const fetcher = vi.fn(async (requestUrl: string) => ({
        url: scenario.url || requestUrl,
        status: scenario.status,
        text: scenario.text,
      }))
      const source = createOjPageSource({
        platform: "ATCODER",
        account: "alice",
        origin: "https://atcoder.jp",
        fetchPage: fetcher,
        retrySleep: async () => {},
      })
      const code = await errorCodeAsync(source.fetchPage(1))
      expect(code, scenario.code + " " + scenario.url).toBe(scenario.code)
      expect(fetcher).toHaveBeenCalledTimes(1)
    }

    const mismatchFetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/history")) {
        return { url, status: 200, text: historyPage(["abc001"]) }
      }
      return {
        url,
        status: 200,
        text: submissionsPage({ rows: [atCoderRow({ id: "11", user: "bob" })] }),
      }
    })
    const mismatch = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: mismatchFetcher,
      retrySleep: async () => {},
    })
    expect(await errorCodeAsync(mismatch.fetchPage(1))).toBe("ACCOUNT_MISMATCH")
    expect(mismatchFetcher).toHaveBeenCalledTimes(2)

    const loginRedirect = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: async (url) => ({
        url: url.endsWith("/history")
          ? "https://atcoder.jp/login?continue=history"
          : "https://atcoder.jp/login",
        status: 200,
        text: "<html><body>login required</body></html>",
      }),
      retrySleep: async () => {},
    })
    expect(await errorCodeAsync(loginRedirect.fetchPage(1))).toBe("LOGIN_REQUIRED")
  })
})

const resumeFixture = () => {
  const fetched: string[] = []
  const history =
    '<!doctype html><html><head><title>alice - AtCoder</title></head><body><nav class="navbar"><a href="/users/alice">alice</a></nav><table><tbody>' +
    '<tr><td><a href="/contests/abc001">abc001</a></td></tr>' +
    '<tr><td><a href="/contests/abc002">abc002</a></td></tr>' +
    "</tbody></table></body></html>"
  const responses: Record<string, string> = {
    "https://atcoder.jp/users/alice/history": history,
    "https://atcoder.jp/contests/abc001/submissions?f.User=alice": submissionsPage({
      contest: "abc001",
      rows: [atCoderRow({ id: "11", contest: "abc001", task: "abc001_a" })],
      nextPage: 2,
    }),
    "https://atcoder.jp/contests/abc001/submissions?f.User=alice&page=2": submissionsPage({
      contest: "abc001",
      rows: [atCoderRow({ id: "12", contest: "abc001", task: "abc001_a" })],
    }),
    "https://atcoder.jp/contests/abc002/submissions?f.User=alice": submissionsPage({
      contest: "abc002",
      rows: [atCoderRow({ id: "21", contest: "abc002", task: "abc002_a" })],
    }),
  }
  const fetcher = vi.fn(async (url: string) => {
    fetched.push(url)
    const text = responses[url]
    if (text === undefined) throw new Error("unexpected AtCoder URL " + url)
    return { url, status: 200, text }
  })
  return { fetched, fetcher }
}

describe("ojpages：AtCoder 新建 source 从任意逻辑页恢复（断点续传）", () => {
  it("新 source 直接 fetchPage(2)：同一 contest 多页先顺序重建第 1 页，再返回第 2 页且不重复抓取", async () => {
    const fixture = resumeFixture()
    const fresh = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fixture.fetcher,
      perPage: 1,
    })
    // 恢复时 runSync 先 prefetch(expectedPage=2)：新 source 尚未重建前置页，不跳抓，由 fetchPage 快进。
    fresh.prefetch?.(2)
    expect(fixture.fetcher).not.toHaveBeenCalled()

    const page2 = await fresh.fetchPage(2)
    expect(page2.records.map((record) => record.external_submit_id)).toEqual(["12"])
    expect(page2.hasNext).toBe(true)
    expect(fixture.fetched).toEqual([
      "https://atcoder.jp/users/alice/history",
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice",
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice&page=2",
    ])

    const page3 = await fresh.fetchPage(3)
    expect(page3.records.map((record) => record.external_submit_id)).toEqual(["21"])
    expect(page3.hasNext).toBe(false)
    expect(fixture.fetched).toEqual([
      "https://atcoder.jp/users/alice/history",
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice",
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice&page=2",
      "https://atcoder.jp/contests/abc002/submissions?f.User=alice",
    ])
    // 已重建的第 1 页仍在缓存中，不重新抓取。
    const page1 = await fresh.fetchPage(1)
    expect(page1.records.map((record) => record.external_submit_id)).toEqual(["11"])
    expect(fixture.fetcher).toHaveBeenCalledTimes(4)
  })

  it("新 source 直接 fetchPage(3)：跨 contest 顺序重建 1..3 页，记录不跳不重", async () => {
    const fixture = resumeFixture()
    const fresh = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fixture.fetcher,
      perPage: 1,
    })
    const page3 = await fresh.fetchPage(3)
    expect(page3.records.map((record) => record.external_submit_id)).toEqual(["21"])
    expect(page3.hasNext).toBe(false)
    expect(fixture.fetched).toEqual([
      "https://atcoder.jp/users/alice/history",
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice",
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice&page=2",
      "https://atcoder.jp/contests/abc002/submissions?f.User=alice",
    ])
    const page2 = await fresh.fetchPage(2)
    expect(page2.records.map((record) => record.external_submit_id)).toEqual(["12"])
  })

  it("runSync 暂停后新建 source 续传 expected_page=2：不报 PAGE_UNAVAILABLE，最终 completed 且页序完整", async () => {
    const fixture = resumeFixture()
    const submittedPages: number[] = []
    const submittedIds: string[] = []
    const client = {
      baseUrl: "https://example.test",
      protocolVersion: 1,
      claim: vi.fn(),
      exchangeToken: vi.fn(),
      createSyncSession: vi.fn(async (input: { perPage: number }) => ({
        session: {
          session_id: "session-1",
          session_token: "session-token",
          expected_page: 1,
          page_delay_seconds: 0,
          expires_at: "2099-01-01T00:00:00Z",
          limits: { max_pages: 2000, max_records: 200000, per_page: input.perPage },
          status: "ACTIVE",
        },
        replayed: false,
      })),
      submitPage: vi.fn(
        async (input: {
          page: number
          records: { external_submit_id: string }[]
          hasNext: boolean
        }) => {
          submittedPages.push(input.page)
          submittedIds.push(...input.records.map((record) => record.external_submit_id))
          return {
            page: input.page,
            accepted: input.records.length,
            duplicated: false,
            completed: !input.hasNext,
            next_expected_page: input.page + 1,
          }
        },
      ),
      getSyncSession: vi.fn(async () => ({
        session_id: "session-1",
        platform: "ATCODER",
        status: "DONE",
        pages_received: 3,
        records_received: 3,
        expected_page: 4,
        completed: true,
        expires_at: "2099-01-01T00:00:00Z",
        last_error: null,
      })),
    } as unknown as PluginClient

    let pause = false
    const firstSource = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fixture.fetcher,
      perPage: 1,
    })
    const paused = await runSync({
      client,
      token: "device-token",
      source: firstSource,
      requestId: "request-atcoder-0001",
      shouldPause: () => pause,
      onProgress: (progress) => {
        if (progress.pagesReceived >= 1) pause = true
      },
    })
    expect(paused.status).toBe("paused")
    if (paused.status !== "paused") return
    expect(paused.continuation.expectedPage).toBe(2)
    expect(submittedPages).toEqual([1])

    // 模拟 startSync 每次新建 source + continuation 从服务端 expected_page=2 续传。
    const resumedSource = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fixture.fetcher,
      perPage: 1,
    })
    const resumed = await runSync({
      client,
      token: "device-token",
      source: resumedSource,
      requestId: "request-atcoder-0001",
      session: paused.continuation,
    })
    expect(resumed.status).toBe("completed")
    expect(submittedPages).toEqual([1, 2, 3])
    expect(submittedIds).toEqual(["11", "12", "21"])
  })

  it("reset 后仍从第 1 页重新开始，并能再次按需重建后续页", async () => {
    const fixture = resumeFixture()
    const source = createOjPageSource({
      platform: "ATCODER",
      account: "alice",
      origin: "https://atcoder.jp",
      fetchPage: fixture.fetcher,
      perPage: 1,
    })
    expect((await source.fetchPage(2)).records.map((record) => record.external_submit_id)).toEqual([
      "12",
    ])
    source.reset?.()
    fixture.fetched.length = 0
    expect((await source.fetchPage(1)).records.map((record) => record.external_submit_id)).toEqual([
      "11",
    ])
    expect(fixture.fetched).toEqual([
      "https://atcoder.jp/users/alice/history",
      "https://atcoder.jp/contests/abc001/submissions?f.User=alice",
    ])
    expect((await source.fetchPage(2)).records.map((record) => record.external_submit_id)).toEqual([
      "12",
    ])
  })
})
