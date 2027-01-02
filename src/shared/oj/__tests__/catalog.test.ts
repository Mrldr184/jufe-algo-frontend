import { describe, expect, it } from "vitest"
import {
  OJ_PLATFORM_CATALOG,
  OJ_PLATFORM_CODES,
  PLATFORM_ORDER_UPPER,
  PLUGIN_PLATFORM_LIST_TEXT,
  PLUGIN_PLATFORMS,
  PLUGIN_SITE_ORIGINS,
  asPluginPlatform,
  getOjPlatform,
  isPluginPlatform,
  platformColorVarOf,
  platformDescriptionOf,
  platformLabelOf,
  pluginPlatformLabel,
} from "../catalog"
import {
  PLUGIN_AUTHORIZE_PATH,
  PLUGIN_LIMITS,
  PLUGIN_MESSAGE_CLAIM,
  PLUGIN_MESSAGE_PKCE,
  PLUGIN_SCOPE,
} from "../../../../packages/oj-protocol/src"
import {
  AUTHORIZE_MESSAGE_CLAIM,
  AUTHORIZE_MESSAGE_PKCE,
  AUTHORIZE_PAGE_PATH,
  buildAuthorizeUrl,
  evaluateAuthorizeMessage,
} from "../../../../packages/userscript/src/auth"
import {
  PLUGIN_MAX_RECORDS_PER_PAGE,
  PLUGIN_PER_PAGE_LIMITS,
} from "../../../../packages/userscript/src/protocol"
import { EXPORT_PLATFORMS } from "@/shared/utils/exportQuery"

describe("OJ 平台展示目录（唯一真相源）", () => {
  it("六个平台按规范顺序排列：CODEFORCES→ATCODER→NOWCODER→LUOGU→QOJ→LEETCODE", () => {
    expect(OJ_PLATFORM_CODES).toEqual([
      "CODEFORCES",
      "ATCODER",
      "NOWCODER",
      "LUOGU",
      "QOJ",
      "LEETCODE",
    ])
    expect(PLATFORM_ORDER_UPPER).toBe(OJ_PLATFORM_CODES)
    expect(OJ_PLATFORM_CATALOG.map((item) => item.code)).toEqual([...OJ_PLATFORM_CODES])
  })

  it("每个平台都有完整的展示元数据，标签与原口径一致", () => {
    expect(OJ_PLATFORM_CATALOG).toHaveLength(6)
    const labels = Object.fromEntries(OJ_PLATFORM_CATALOG.map((item) => [item.code, item.label]))
    expect(labels).toEqual({
      CODEFORCES: "CodeForces",
      ATCODER: "AtCoder",
      NOWCODER: "牛客",
      LUOGU: "洛谷",
      QOJ: "QOJ",
      LEETCODE: "力扣",
    })
    for (const item of OJ_PLATFORM_CATALOG) {
      expect(item.label.length).toBeGreaterThan(0)
      expect(item.colorVar).toMatch(/^var\(--oj-[a-z]+\)$/)
      expect(item.description.length).toBeGreaterThan(0)
      expect(item.placeholder.length).toBeGreaterThan(0)
      expect(item.profileUrlBase).toMatch(/^https:\/\//)
      expect(item.profileUrlBase.endsWith("/")).toBe(true)
      expect(item.legacyName.length).toBeGreaterThan(0)
    }
    expect(getOjPlatform("CODEFORCES")?.profileUrlBase).toBe("https://codeforces.com/profile/")
    expect(getOjPlatform("LUOGU")?.profileUrlBase).toBe("https://www.luogu.com.cn/user/")
    expect(getOjPlatform("LEETCODE")?.profileUrlBase).toBe("https://leetcode.cn/u/")
    expect(getOjPlatform(" QOJ ")?.code).toBe("QOJ")
    expect(getOjPlatform("LuoGu")).toBeNull()
    expect(getOjPlatform("")).toBeNull()
    expect(getOjPlatform(null)).toBeNull()
  })

  it("只有插件平台带站点 origins；与共享协议一致", () => {
    for (const item of OJ_PLATFORM_CATALOG) {
      if (isPluginPlatform(item.code)) {
        expect(item.pluginOrigins).toEqual(PLUGIN_SITE_ORIGINS[item.code])
        expect(item.pluginOrigins.length).toBeGreaterThan(0)
      } else {
        expect(item.pluginOrigins).toEqual([])
      }
    }
    expect(PLUGIN_PLATFORMS).toEqual(["LUOGU", "QOJ", "ATCODER"])
    expect(PLUGIN_SITE_ORIGINS).toEqual({
      LUOGU: ["https://www.luogu.com.cn", "https://luogu.com.cn"],
      QOJ: ["https://qoj.ac"],
      ATCODER: ["https://atcoder.jp"],
    })
  })

  it("标签/颜色/说明 helper 只认规范键：未知键原样返回，空值不编造", () => {
    expect(platformLabelOf("LEETCODE")).toBe("力扣")
    expect(platformLabelOf("  ATCODER  ")).toBe("AtCoder")
    expect(platformLabelOf("NOWCODER")).toBe("牛客")
    expect(platformLabelOf("HDU")).toBe("HDU")
    expect(platformLabelOf("LuoGu")).toBe("LuoGu")
    expect(platformLabelOf("")).toBe("")
    expect(platformLabelOf(null)).toBe("")
    expect(platformLabelOf(undefined)).toBe("")

    expect(platformColorVarOf("ATCODER")).toBe("var(--oj-atcoder)")
    expect(platformColorVarOf("LEETCODE")).toBe("var(--oj-leetcode)")
    expect(platformColorVarOf("HDU")).toBe("var(--ink-3)")
    expect(platformColorVarOf("")).toBe("var(--ink-3)")
    expect(platformColorVarOf(null)).toBe("var(--ink-3)")

    expect(platformDescriptionOf("LEETCODE")).toContain("leetcode.cn")
    expect(platformDescriptionOf("HDU")).toBe("")
    for (const platform of PLUGIN_PLATFORMS) {
      const description = platformDescriptionOf(platform)
      expect(description).toContain("浏览器插件")
      expect(description).toContain("打开并登录")
      expect(description).toContain("JUFE 同步")
      expect(description).toContain("连接 JUFE Algo")
      expect(description).not.toContain("服务端抓取")
    }
  })

  it("插件平台解析只认规范键（trim+upper 命中），越界返回 null；展示名同源", () => {
    expect(asPluginPlatform("luogu")).toBe("LUOGU")
    expect(asPluginPlatform(" qoj ")).toBe("QOJ")
    expect(asPluginPlatform("ATCODER")).toBe("ATCODER")
    expect(asPluginPlatform("LuoGu")).toBe("LUOGU")
    expect(asPluginPlatform("CODEFORCES")).toBeNull()
    expect(asPluginPlatform("")).toBeNull()
    expect(asPluginPlatform(null)).toBeNull()
    expect(isPluginPlatform("ATCODER")).toBe(true)
    expect(isPluginPlatform("LEETCODE")).toBe(false)
    expect(isPluginPlatform(42)).toBe(false)
    expect(pluginPlatformLabel("LUOGU")).toBe("洛谷")
    expect(pluginPlatformLabel("qoj")).toBe("QOJ")
    expect(pluginPlatformLabel("ATCODER")).toBe("AtCoder")
    expect(pluginPlatformLabel("HDU")).toBe("HDU")
    expect(pluginPlatformLabel("")).toBe("未知平台")
    expect(pluginPlatformLabel(null)).toBe("未知平台")
    expect(PLUGIN_PLATFORM_LIST_TEXT).toBe("洛谷 / QOJ / AtCoder")
  })

  it("导出旧协议名与展示顺序由目录 legacyName 派生", () => {
    expect(EXPORT_PLATFORMS).toEqual(OJ_PLATFORM_CATALOG.map((item) => item.legacyName))
    expect(EXPORT_PLATFORMS).toEqual([
      "CodeForces",
      "AtCoder",
      "NowCoder",
      "LuoGu",
      "QOJ",
      "LeetCode",
    ])
  })
})

describe("userscript 协议与共享目录一致", () => {
  it("授权路径、消息类型、scope 只有一份定义", () => {
    expect(PLUGIN_AUTHORIZE_PATH).toBe("/plugin/authorize")
    expect(AUTHORIZE_PAGE_PATH).toBe(PLUGIN_AUTHORIZE_PATH)
    expect(AUTHORIZE_MESSAGE_PKCE).toBe(PLUGIN_MESSAGE_PKCE)
    expect(AUTHORIZE_MESSAGE_CLAIM).toBe(PLUGIN_MESSAGE_CLAIM)
    expect(PLUGIN_MESSAGE_PKCE).toBe("jufe-algo:plugin-pkce")
    expect(PLUGIN_MESSAGE_CLAIM).toBe("jufe-algo:plugin-claim")
    expect(PLUGIN_SCOPE).toBe("oj.sync")
  })

  it("脚本的每页上限/页数上限与共享配额一致", () => {
    for (const platform of PLUGIN_PLATFORMS) {
      expect(PLUGIN_PER_PAGE_LIMITS[platform]).toBe(PLUGIN_LIMITS[platform].perPage)
    }
    expect(PLUGIN_MAX_RECORDS_PER_PAGE).toBe(
      Math.max(...PLUGIN_PLATFORMS.map((platform) => PLUGIN_LIMITS[platform].perPage)),
    )
    expect(Object.keys(PLUGIN_LIMITS)).toEqual([...PLUGIN_PLATFORMS])
    expect(PLUGIN_LIMITS.LUOGU).toEqual({ perPage: 20, maxPages: 500, maxRecords: 10000 })
    expect(PLUGIN_LIMITS.QOJ).toEqual({ perPage: 100, maxPages: 200, maxRecords: 20000 })
    expect(PLUGIN_LIMITS.ATCODER).toEqual({ perPage: 100, maxPages: 2000, maxRecords: 200000 })
  })

  it("脚本打开的授权页地址与消息接收端使用同一套常量", () => {
    const url = buildAuthorizeUrl({
      apiOrigin: "https://jufe.example/",
      platform: "ATCODER",
      state: "state-abcdefghijklmnop",
      codeChallenge: "A".repeat(43),
      clientVersion: "0.4.3",
      openerOrigin: "https://atcoder.jp",
    })
    const parsed = new URL(url)
    expect(url.startsWith("https://jufe.example" + PLUGIN_AUTHORIZE_PATH + "?")).toBe(true)
    expect(parsed.pathname).toBe("/plugin/authorize")
    expect(parsed.searchParams.get("scope")).toBe(PLUGIN_SCOPE)
    expect(new URL(url).searchParams.get("platform")).toBe("ATCODER")

    const verdict = evaluateAuthorizeMessage({
      apiOrigin: "https://jufe.example",
      expectedPlatform: "ATCODER",
      event: {
        origin: "https://jufe.example",
        data: {
          type: PLUGIN_MESSAGE_PKCE,
          platform: "ATCODER",
          code_verifier: "p".repeat(43),
        },
      },
    })
    expect(verdict).toEqual({
      accept: true,
      kind: "pkce",
      platform: "ATCODER",
      verifier: "p".repeat(43),
    })
  })
})
