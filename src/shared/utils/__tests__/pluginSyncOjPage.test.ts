/**
 * 洛谷 / QOJ 页面解析与 OJ 数据源单测（W3d-07 mock 版本的同一套解析器）。
 */
import { describe, expect, it, vi } from "vitest"
import {
  OjPageError,
  buildOjRecordUrl,
  createOjPageSource,
  discoverOjAccount,
  parseLuoguCurrentUid,
  parseLuoguRecordPage,
  parseQojCurrentUsername,
  parseQojRecordPage,
  qojTimeToIso,
  readLuoguUidCookie,
} from "../../../../packages/userscript/src/ojpages"
import {
  LUOGU_LANGUAGE_FALLBACK,
  LUOGU_LANGUAGE_NAMES,
  luoguLanguageName,
} from "../../../../packages/userscript/src/luoguLanguages"

const UID = "123456"

const luoguRow = (id: number, status: number, uid = UID, language = 34) => ({
  id,
  submitTime: 1765000000 + id,
  status,
  language,
  problem: { pid: "P" + id, title: "Problem " + id },
  user: { uid: Number(uid) },
})

const luoguHtml = (rows: unknown[], perPage: number, count: number, uid = UID) => {
  const context = {
    currentUser: { uid: Number(uid) },
    currentData: { records: { result: rows, perPage, count } },
  }
  return (
    '<script>window._feInjection = JSON.parse(decodeURIComponent("' +
    encodeURIComponent(JSON.stringify(context)) +
    '"));</script>'
  )
}

const qojRow = (id: number, verdict: string, time: string, username = "alice") =>
  "<tr>" +
  '<td><a href="/submission/' +
  id +
  '">#' +
  id +
  "</a></td>" +
  '<td><a href="/problem/' +
  (600 + id) +
  '">Problem ' +
  (600 + id) +
  "</a></td>" +
  '<td><a href="/user/profile/' +
  username +
  '">' +
  username +
  "</a></td>" +
  "<td>" +
  verdict +
  "</td>" +
  "<td>100</td>" +
  "<td>256 MB</td>" +
  "<td>C++17</td>" +
  "<td>&nbsp;</td>" +
  "<td>" +
  time +
  "</td>" +
  "</tr>"

const qojHtml = (rows: string[], hasNext: boolean, username = "alice") =>
  '<div><a href="/user/profile/' +
  username +
  '">' +
  username +
  '</a> <a href="/logout">Logout</a></div>' +
  "<table><tbody>" +
  rows.join("") +
  "</tbody></table>" +
  (hasNext ? '<a href="/submissions?page=2&amp;submitter=' + username + '">Next</a>' : "")

describe("ojpages：洛谷解析", () => {
  it("解析当前 UID 与记录页（判题映射 / hasNext / remoteCount）", () => {
    const html = luoguHtml(
      [luoguRow(1, 12), luoguRow(2, 6), luoguRow(3, 5), luoguRow(4, 12, UID, 12)],
      4,
      5,
    )
    expect(parseLuoguCurrentUid(html)).toBe(UID)
    const page = parseLuoguRecordPage(html, { expectedUid: UID, page: 1 })
    expect(page.remoteCount).toBe(5)
    expect(page.hasNext).toBe(true)
    expect(page.records.map((record) => record.verdict)).toEqual([
      "AC",
      "WRONG_ANSWER",
      "TIME_LIMIT_EXCEEDED",
      "AC",
    ])
    expect(page.records[0]).toMatchObject({
      external_submit_id: "1",
      problem_key: "P1",
      problem_name: "Problem 1",
      language: "C++23",
    })
    expect(page.records[3]).toMatchObject({
      external_submit_id: "4",
      language: "C++17",
    })
    expect(page.records[0].submitted_at).toBe(new Date((1765000000 + 1) * 1000).toISOString())
  })

  it("语言目录表驱动：每一项都解析为目录中的官方名，未知 ID 回落 Others", () => {
    for (const [id, name] of Object.entries(LUOGU_LANGUAGE_NAMES)) {
      const page = parseLuoguRecordPage(luoguHtml([luoguRow(1, 12, UID, Number(id))], 1, 1), {
        expectedUid: UID,
        page: 1,
      })
      expect(page.records[0]?.language, `洛谷语言 ${id}`).toBe(name)
    }
    expect(luoguLanguageName(9999)).toBe(LUOGU_LANGUAGE_FALLBACK)
    expect(luoguLanguageName(9999)).toBe("Others")
    const unknown = parseLuoguRecordPage(luoguHtml([luoguRow(911, 12, UID, 999867)], 1, 1), {
      expectedUid: UID,
      page: 1,
    })
    expect(unknown.records[0].language).toBe("Others")
  })

  it("C++ 家族使用官方完整标签（不混为 C++ 或 Others）", () => {
    expect([3, 4, 11, 12, 27, 28, 34].map((id) => luoguLanguageName(id))).toEqual([
      "C++98",
      "C++11",
      "C++14",
      "C++17",
      "C++20",
      "C++14 (GCC 9)",
      "C++23",
    ])
  })

  it("language 非数字 / 负数 / 非整数仍按 LAYOUT_CHANGED 停止解析，不吞错", () => {
    for (const language of ["12", null, undefined, -1, 1.5]) {
      const row = { ...luoguRow(1, 12), language }
      let error: unknown
      try {
        parseLuoguRecordPage(luoguHtml([row], 1, 1), { expectedUid: UID, page: 1 })
      } catch (value) {
        error = value
      }
      expect(error, `language=${String(language)}`).toBeInstanceOf(OjPageError)
      expect((error as OjPageError).code).toBe("LAYOUT_CHANGED")
    }
  })

  it("最后一页 hasNext=false；别人的提交页直接拒绝（不写数据）", () => {
    const last = parseLuoguRecordPage(luoguHtml([luoguRow(4, 12), luoguRow(5, 12)], 3, 5), {
      expectedUid: UID,
      page: 2,
    })
    expect(last.hasNext).toBe(false)

    let error: unknown
    try {
      parseLuoguRecordPage(luoguHtml([luoguRow(9, 12, "999")], 3, 1), {
        expectedUid: UID,
        page: 1,
      })
    } catch (value) {
      error = value
    }
    expect(error).toBeInstanceOf(OjPageError)
    expect((error as OjPageError).code).toBe("ACCOUNT_MISMATCH")
  })

  it("未登录 / 结构变化给出明确错误（不猜 HTML）", () => {
    expect(() => parseLuoguCurrentUid("<title>登录 - 洛谷</title>")).toThrow(OjPageError)
    expect(() => parseLuoguCurrentUid("<html>no context</html>")).toThrow(OjPageError)
  })

  it("Cookie 兜底：_uid 必须是正整数，缺失/非法返回 undefined", () => {
    expect(readLuoguUidCookie("a=1; _uid=123456; b=2")).toBe(UID)
    expect(readLuoguUidCookie("_uid=0")).toBeUndefined()
    expect(readLuoguUidCookie("_uid=abc")).toBeUndefined()
    expect(readLuoguUidCookie("foo=bar")).toBeUndefined()
  })

  it("记录页返回 needLogin / UserUnloginException 时抛 LOGIN_REQUIRED（不当布局变化）", () => {
    const contexts = [
      { data: { needLogin: 1 } },
      { data: { error: { errorType: "LuoguWeb\\Spilopelia\\Exception\\UserUnloginException" } } },
    ]
    for (const context of contexts) {
      const html =
        '<script>window._feInjection = JSON.parse(decodeURIComponent("' +
        encodeURIComponent(JSON.stringify(context)) +
        '"));</script>'
      let error: unknown
      try {
        parseLuoguRecordPage(html, { expectedUid: UID, page: 1 })
      } catch (value) {
        error = value
      }
      expect((error as OjPageError).code).toBe("LOGIN_REQUIRED")
    }
  })
})

describe("ojpages：QOJ 解析", () => {
  it("解析用户名、判题文本、时间（UTC+8）与 hasNext", () => {
    const html = qojHtml(
      [
        qojRow(5000, "Accepted", "2026-12-08 23:00:00"),
        qojRow(5001, "Wrong Answer", "2026-12-08 23:01:00"),
      ],
      true,
    )
    expect(parseQojCurrentUsername(html)).toBe("alice")
    const page = parseQojRecordPage(html, { expectedUsername: "alice", page: 1 })
    expect(page.hasNext).toBe(true)
    expect(page.records[0].verdict).toBe("AC")
    expect(page.records[0].problem_key).toBe("5600")
    expect(page.records[1].verdict).toBe("WRONG_ANSWER")
    expect(page.records[0].submitted_at).toBe("2026-12-08T15:00:00.000Z")
    expect(qojTimeToIso("not-a-time")).toBeUndefined()
  })

  it("人机验证 / 账号不一致 / 未登录都停下", () => {
    expect(() => parseQojCurrentUsername("Just a moment...")).toThrow(OjPageError)
    expect(() =>
      parseQojRecordPage("Just a moment...", { expectedUsername: "alice", page: 1 }),
    ).toThrow(OjPageError)
    expect(() =>
      parseQojRecordPage(
        qojHtml([qojRow(1, "Accepted", "2026-12-08 23:00:00", "bob")], false, "bob"),
        { expectedUsername: "alice", page: 1 },
      ),
    ).toThrow(OjPageError)
    expect(() => parseQojCurrentUsername("<html>nothing</html>")).toThrow(OjPageError)
  })
})

const luoguRecordFetcher = () =>
  vi.fn(async (url: string) => {
    const parsed = new URL(url)
    const page = Number(parsed.searchParams.get("page") ?? "1")
    const rows =
      page === 1
        ? [luoguRow(1, 12), luoguRow(2, 6), luoguRow(3, 12)]
        : [luoguRow(4, 12), luoguRow(5, 12)]
    return {
      url,
      status: 200,
      text: luoguHtml(rows, 3, 5),
    }
  })

describe("ojpages：数据源与 URL 安全", () => {
  it("remoteCount 只读第 1 页（用页面自带 count），fetchPage 复用缓存并按需抓下一页", async () => {
    const fetcher = luoguRecordFetcher()
    const source = createOjPageSource({
      platform: "LUOGU",
      account: UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: fetcher,
      perPage: 3,
    })
    await expect(source.remoteCount()).resolves.toBe(5)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith("https://www.luogu.com.cn/record/list?user=123456&page=1")
    const pageOne = await source.fetchPage(1)
    expect(pageOne.records).toHaveLength(3)
    expect(fetcher).toHaveBeenCalledTimes(1)
    const pageTwo = await source.fetchPage(2)
    expect(pageTwo.records).toHaveLength(2)
    expect(pageTwo.hasNext).toBe(false)
    expect(fetcher).toHaveBeenCalledTimes(2)
    await expect(source.remoteCount()).resolves.toBe(5)
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it("prefetch 只保留 1 个在途抓取：fetchPage 复用预取结果，不再重复请求", async () => {
    const fetcher = luoguRecordFetcher()
    const source = createOjPageSource({
      platform: "LUOGU",
      account: UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: fetcher,
      perPage: 3,
    })
    source.prefetch?.(2)
    source.prefetch?.(3)
    const pageTwo = await source.fetchPage(2)
    expect(pageTwo.records).toHaveLength(2)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher.mock.calls[0][0]).toContain("page=2")
  })

  it("QOJ 页面没有 count：多页时 remoteCount 声明未知(0)，单页时用条数", async () => {
    const multiFetcher = vi.fn(async (url: string) => ({
      url,
      status: 200,
      text: (() => {
        const page = Number(new URL(url).searchParams.get("page") ?? "1")
        return page === 1
          ? qojHtml([qojRow(1, "Accepted", "2026-12-08 23:00:00")], true)
          : qojHtml([qojRow(2, "Accepted", "2026-12-08 23:01:00")], false)
      })(),
    }))
    const multi = createOjPageSource({
      platform: "QOJ",
      account: "alice",
      origin: "https://qoj.ac",
      fetchPage: multiFetcher,
      perPage: 1,
    })
    await expect(multi.remoteCount()).resolves.toBe(0)
    expect(multiFetcher).toHaveBeenCalledTimes(1)

    const singleFetcher = vi.fn(async (url: string) => ({
      url,
      status: 200,
      text: qojHtml([qojRow(9, "Accepted", "2026-12-08 23:00:00")], false),
    }))
    const single = createOjPageSource({
      platform: "QOJ",
      account: "alice",
      origin: "https://qoj.ac",
      fetchPage: singleFetcher,
      perPage: 1,
    })
    await expect(single.remoteCount()).resolves.toBe(1)
  })

  it("单页失败按 500/1000ms 指数退避重试，成功后只算一次抓取", async () => {
    const delays: number[] = []
    let attempts = 0
    const fetcher = vi.fn(async (url: string) => {
      attempts += 1
      if (attempts <= 2) return { url, status: 503, text: "" }
      return { url, status: 200, text: luoguHtml([luoguRow(4, 12), luoguRow(5, 12)], 3, 5) }
    })
    const source = createOjPageSource({
      platform: "LUOGU",
      account: UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: fetcher,
      perPage: 3,
      retrySleep: async (milliseconds) => {
        delays.push(milliseconds)
      },
    })
    const slice = await source.fetchPage(2)
    expect(slice.records).toHaveLength(2)
    expect(attempts).toBe(3)
    expect(delays).toEqual([500, 1000])
  })

  it("重试 3 次仍失败则抛 PAGE_UNAVAILABLE，不假装成功", async () => {
    const delays: number[] = []
    const fetcher = vi.fn(async (url: string) => ({ url, status: 500, text: "" }))
    const source = createOjPageSource({
      platform: "LUOGU",
      account: UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: fetcher,
      perPage: 3,
      retrySleep: async (milliseconds) => {
        delays.push(milliseconds)
      },
    })
    const error = await source.fetchPage(1).catch((value: unknown) => value)
    expect(error).toBeInstanceOf(OjPageError)
    expect((error as OjPageError).code).toBe("PAGE_UNAVAILABLE")
    expect(fetcher).toHaveBeenCalledTimes(4)
    expect(delays).toEqual([500, 1000, 2000])
  })

  it("风控 / 登录失效不重试（绝不自动重试人机验证）", async () => {
    const challengeFetcher = vi.fn(async (url: string) => ({
      url,
      status: 200,
      text: "<html>Just a moment...</html>",
    }))
    const challengeSource = createOjPageSource({
      platform: "QOJ",
      account: "alice",
      origin: "https://qoj.ac",
      fetchPage: challengeFetcher,
      retrySleep: async () => {},
    })
    const challengeError = await challengeSource.fetchPage(1).catch((value: unknown) => value)
    expect((challengeError as OjPageError).code).toBe("CHALLENGE")
    expect(challengeFetcher).toHaveBeenCalledTimes(1)

    const loginFetcher = vi.fn(async (url: string) => ({ url, status: 403, text: "" }))
    const loginSource = createOjPageSource({
      platform: "LUOGU",
      account: UID,
      origin: "https://www.luogu.com.cn",
      fetchPage: loginFetcher,
      retrySleep: async () => {},
    })
    const loginError = await loginSource.fetchPage(1).catch((value: unknown) => value)
    expect((loginError as OjPageError).code).toBe("LOGIN_REQUIRED")
    expect(loginFetcher).toHaveBeenCalledTimes(1)
  })

  it("只允许白名单 origin；未知站点 URL 直接拒绝", () => {
    expect(buildOjRecordUrl("LUOGU", "https://www.luogu.com.cn", UID, 1)).toBe(
      "https://www.luogu.com.cn/record/list?user=123456&page=1",
    )
    expect(buildOjRecordUrl("QOJ", "https://qoj.ac", "alice", 2)).toBe(
      "https://qoj.ac/submissions?page=2&submitter=alice",
    )
    expect(() => buildOjRecordUrl("QOJ", "https://evil.example", "alice", 1)).toThrow(OjPageError)
  })

  it("discoverOjAccount：QOJ 从页面头部取当前用户名", async () => {
    const fetcher = async (url: string) => ({
      url,
      status: 200,
      text: qojHtml([qojRow(1, "Accepted", "2026-12-08 23:00:00")], false),
    })
    await expect(
      discoverOjAccount({ platform: "QOJ", origin: "https://qoj.ac", fetchPage: fetcher }),
    ).resolves.toBe("alice")
  })

  it("discoverOjAccount：洛谷优先用当前页 HTML / _uid Cookie，不 fetch 首页", async () => {
    const fetcher = vi.fn(async (url: string) => ({ url, status: 200, text: "" }))
    await expect(
      discoverOjAccount({
        platform: "LUOGU",
        origin: "https://www.luogu.com.cn",
        fetchPage: fetcher,
        currentPageHtml: luoguHtml([], 20, 0),
      }),
    ).resolves.toBe(UID)
    expect(fetcher).not.toHaveBeenCalled()

    await expect(
      discoverOjAccount({
        platform: "LUOGU",
        origin: "https://www.luogu.com.cn",
        fetchPage: fetcher,
        currentPageHtml: "<html>no context</html>",
        cookie: "_uid=" + UID,
      }),
    ).resolves.toBe(UID)
    expect(fetcher).not.toHaveBeenCalled()
  })

  it("discoverOjAccount：当前页与 Cookie 都没有时才 fetch 首页兜底", async () => {
    const fetcher = vi.fn(async (url: string) => ({
      url,
      status: 200,
      text: luoguHtml([], 20, 0),
    }))
    await expect(
      discoverOjAccount({
        platform: "LUOGU",
        origin: "https://www.luogu.com.cn",
        fetchPage: fetcher,
      }),
    ).resolves.toBe(UID)
    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(fetcher).toHaveBeenCalledWith("https://www.luogu.com.cn/")
  })
})
