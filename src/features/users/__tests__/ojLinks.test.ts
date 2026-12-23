/**
 * 用户主页 OJ 外链纯函数：六平台映射、校验、编码与排序去重。
 */
import { describe, expect, it } from "vitest"
import type { UserOJAccount } from "../api"
import { buildOjProfileLinks, ojProfileUrl } from "../ojLinks"

const ALLOWED_HOSTS = new Set([
  "codeforces.com",
  "atcoder.jp",
  "ac.nowcoder.com",
  "www.luogu.com.cn",
  "leetcode.cn",
  "qoj.ac",
])

const expectSafeHttpsUrl = (href: string | null): URL => {
  expect(href).not.toBeNull()
  expect(href!.startsWith("https://")).toBe(true)
  const url = new URL(href!)
  expect(url.protocol).toBe("https:")
  expect(ALLOWED_HOSTS.has(url.hostname)).toBe(true)
  return url
}

describe("ojProfileUrl", () => {
  it("六个平台按固定用户页形制生成链接", () => {
    const cases: Array<[string, string, string]> = [
      ["CODEFORCES", "tourist", "https://codeforces.com/profile/tourist"],
      ["ATCODER", "chokudai", "https://atcoder.jp/users/chokudai"],
      ["NOWCODER", "123456", "https://ac.nowcoder.com/acm/contest/profile/123456"],
      ["LUOGU", "12345", "https://www.luogu.com.cn/user/12345"],
      ["LEETCODE", "lee_code-1", "https://leetcode.cn/u/lee_code-1/"],
      ["QOJ", "qitongyu", "https://qoj.ac/user/profile/qitongyu"],
    ]
    for (const [platform, handle, expected] of cases) {
      const href = ojProfileUrl(platform, handle)
      expect(href).toBe(expected)
      expectSafeHttpsUrl(href)
    }
  })

  it("保留 handle 大小写并去除首尾空白，平台键可忽略大小写", () => {
    expect(ojProfileUrl("CODEFORCES", "  Tourist  ")).toBe("https://codeforces.com/profile/Tourist")
    expect(ojProfileUrl("codeforces", "Tourist")).toBe("https://codeforces.com/profile/Tourist")
    expect(ojProfileUrl("ATCODER", "\tchokudai\n")).toBe("https://atcoder.jp/users/chokudai")
  })

  it.each([
    ["CODEFORCES", ""],
    ["CODEFORCES", "   "],
    ["CODEFORCES", "a".repeat(65)],
    ["CODEFORCES", "a b"],
    ["CODEFORCES", "a\tb"],
    ["CODEFORCES", "a\u0000b"],
    ["ACE", "tourist"],
    ["javascript:alert(1)", "x"],
    ["//evil.example", "x"],
    ["NOWCODER", "abc"],
    ["NOWCODER", "12 34"],
    ["NOWCODER", "１２３"],
    ["NOWCODER", "1".repeat(21)],
    ["LUOGU", "luogu_user"],
    ["LUOGU", "12 34"],
    ["LEETCODE", "a/b"],
    ["LEETCODE", "a.b"],
    ["LEETCODE", "a".repeat(65)],
    [null, "tourist"],
    [undefined, "tourist"],
    ["CODEFORCES", null],
    ["CODEFORCES", undefined],
  ])("不可构造时返回 null：%s / %s", (platform, handle) => {
    expect(ojProfileUrl(platform, handle)).toBeNull()
  })

  it("特殊 handle 只编码进路径段，不改变协议、主机、查询或锚点", () => {
    const cases: Array<[string, string, string]> = [
      ["CODEFORCES", "a/b", "https://codeforces.com/profile/a%2Fb"],
      ["CODEFORCES", "a?x=1", "https://codeforces.com/profile/a%3Fx%3D1"],
      ["ATCODER", "a#hash", "https://atcoder.jp/users/a%23hash"],
      ["QOJ", "a%2Fb", "https://qoj.ac/user/profile/a%252Fb"],
      ["QOJ", "张三", "https://qoj.ac/user/profile/%E5%BC%A0%E4%B8%89"],
      ["CODEFORCES", "//evil.example", "https://codeforces.com/profile/%2F%2Fevil.example"],
    ]
    for (const [platform, handle, expected] of cases) {
      const href = ojProfileUrl(platform, handle)
      expect(href).toBe(expected)
      const url = expectSafeHttpsUrl(href)
      expect(url.search).toBe("")
      expect(url.hash).toBe("")
      expect(url.pathname.endsWith(encodeURIComponent(handle))).toBe(true)
    }
  })
})

describe("buildOjProfileLinks", () => {
  it("过滤无效项、按平台固定顺序输出并同平台去重", () => {
    const accounts: UserOJAccount[] = [
      { platform: "QOJ", username: "qoj_user" },
      { platform: "LEETCODE", username: "lee_code-1" },
      { platform: "NOWCODER", username: "not-a-number" },
      { platform: "CODEFORCES", username: "Tourist" },
      { platform: "LUOGU", username: "12345" },
      { platform: "ATCODER", username: "chokudai" },
      { platform: "CODEFORCES", username: "Second" },
      { platform: "NOWCODER", username: "654321" },
    ]
    const links = buildOjProfileLinks(accounts)
    // 规范顺序统一为 CODEFORCES, ATCODER, NOWCODER, LUOGU, QOJ, LEETCODE
    expect(links.map((link) => link.platform)).toEqual([
      "CODEFORCES",
      "ATCODER",
      "NOWCODER",
      "LUOGU",
      "QOJ",
      "LEETCODE",
    ])
    expect(links.map((link) => link.label)).toEqual([
      "CodeForces",
      "AtCoder",
      "牛客",
      "洛谷",
      "QOJ",
      "力扣",
    ])
    const codeforces = links.find((link) => link.platform === "CODEFORCES")
    expect(codeforces?.username).toBe("Tourist")
    expect(codeforces?.href).toBe("https://codeforces.com/profile/Tourist")
    expect(new Set(links.map((link) => link.href)).size).toBe(links.length)
    for (const link of links) expectSafeHttpsUrl(link.href)
  })

  it("未知平台、无效 handle 均跳过；空输入返回空列表", () => {
    const unknown = { platform: "ACE", username: "tourist" } as unknown as UserOJAccount
    expect(
      buildOjProfileLinks([
        unknown,
        { platform: "NOWCODER", username: "abc" },
        { platform: "LUOGU", username: "not-uid" },
        { platform: "LEETCODE", username: "bad/name" },
        { platform: "CODEFORCES", username: "   " },
      ]),
    ).toEqual([])
    expect(buildOjProfileLinks([])).toEqual([])
    expect(buildOjProfileLinks(null)).toEqual([])
    expect(buildOjProfileLinks(undefined)).toEqual([])
  })

  it("同平台首条无效时采用后续有效记录", () => {
    const links = buildOjProfileLinks([
      { platform: "LUOGU", username: "not-uid" },
      { platform: "LUOGU", username: "12345" },
    ])
    expect(links).toHaveLength(1)
    expect(links[0]!.href).toBe("https://www.luogu.com.cn/user/12345")
  })
})
