/**
 * I-172 回归：授权页把 PKCE verifier / claim_code 发给 **opener（洛谷/QOJ）**，
 * 不能用 JUFE 本站 origin 当 targetOrigin（浏览器会静默丢弃，导致 token 交换必 422）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { notifyOpenerAuthorization, usePluginAuthorizations } from "../usePluginAuthorizations"
import { PLUGIN_GRANT } from "@/test/msw/handlers"

type PostMessageMock = ReturnType<typeof vi.fn>

const setOpener = (target: { postMessage: PostMessageMock } | null): void => {
  Object.defineProperty(window, "opener", { value: target, configurable: true })
}

const setSearch = (search: string): void => {
  window.history.replaceState({}, "", "/plugin/authorize" + search)
}

describe("usePluginAuthorizations（I-172：verifier/claim 发给 opener）", () => {
  beforeEach(() => {
    setSearch("")
    setOpener(null)
  })

  afterEach(() => {
    window.history.replaceState({}, "", "/")
    setOpener(null)
  })

  it("query.origin 命中白名单时只发给它；消息格式与插件契约一致", async () => {
    const postMessage = vi.fn()
    setOpener({ postMessage })
    setSearch("?origin=https%3A%2F%2Fwww.luogu.com.cn")

    const flow = usePluginAuthorizations()
    const message = await flow.create("LUOGU")

    expect(message).toBe("")
    expect(flow.grant.value).toEqual(PLUGIN_GRANT)
    expect(postMessage).toHaveBeenCalledTimes(2)

    const [pkce, pkceTarget] = postMessage.mock.calls[0]
    expect(pkceTarget).toBe("https://www.luogu.com.cn")
    expect(pkce.type).toBe("jufe-algo:plugin-pkce")
    expect(pkce.platform).toBe("LUOGU")
    expect(pkce.code_verifier).toMatch(/^[A-Za-z0-9_-]{43}$/)

    const [claim, claimTarget] = postMessage.mock.calls[1]
    expect(claimTarget).toBe("https://www.luogu.com.cn")
    expect(claim).toEqual({
      type: "jufe-algo:plugin-claim",
      platform: "LUOGU",
      claim_code: PLUGIN_GRANT.claim_code,
      expires_at: PLUGIN_GRANT.claim_code_expires_at,
    })

    // 回归点：本站 origin（JUFE）永远不能当 targetOrigin。
    for (const call of postMessage.mock.calls) {
      expect(call[1]).not.toBe(window.location.origin)
      expect(call[1]).not.toBe("*")
    }
  })

  it("无 query 时回退到平台候选表（洛谷两个 origin 都发）", async () => {
    const postMessage = vi.fn()
    setOpener({ postMessage })

    const flow = usePluginAuthorizations()
    await flow.create("LUOGU")

    expect(postMessage.mock.calls.map((call) => call[1])).toEqual([
      "https://www.luogu.com.cn",
      "https://www.luogu.com.cn",
      "https://luogu.com.cn",
      "https://luogu.com.cn",
    ])
    expect(flow.grantWarning.value).toBe("")
  })

  it("AtCoder 授权：候选 opener 只有 https://atcoder.jp，消息平台为 ATCODER", async () => {
    const postMessage = vi.fn()
    setOpener({ postMessage })
    setSearch("")
    const flow = usePluginAuthorizations()
    await flow.create("ATCODER")
    expect(postMessage.mock.calls.map((call) => call[1])).toEqual([
      "https://atcoder.jp",
      "https://atcoder.jp",
    ])
    expect(postMessage.mock.calls[0]?.[0]).toMatchObject({
      type: "jufe-algo:plugin-pkce",
      platform: "ATCODER",
    })
    expect(postMessage.mock.calls[1]?.[0]).toMatchObject({
      type: "jufe-algo:plugin-claim",
      platform: "ATCODER",
    })
    expect(flow.grantWarning.value).toBe("")
  })

  it("没有 opener（直接访问本页）时不发任何消息，并给出可见提示", async () => {
    const flow = usePluginAuthorizations()
    await flow.create("QOJ")

    expect(flow.grant.value).not.toBeNull()
    expect(flow.grantWarning.value).not.toBe("")
  })

  it("query.origin 是本站/非法 origin 时被白名单拦下，回退到平台候选", async () => {
    const postMessage = vi.fn()
    setOpener({ postMessage })
    setSearch("?origin=https%3A%2F%2F47.98.117.254")

    const flow = usePluginAuthorizations()
    await flow.create("QOJ")

    expect(postMessage.mock.calls.map((call) => call[1])).toEqual([
      "https://qoj.ac",
      "https://qoj.ac",
    ])
    for (const call of postMessage.mock.calls) {
      expect(call[1]).not.toContain("47.98.117.254")
    }
  })

  it("notifyOpenerAuthorization 是纯函数：可直接断言目标 origin 与消息顺序", () => {
    const postMessage = vi.fn()
    const result = notifyOpenerAuthorization({
      opener: { postMessage },
      search: "",
      referrer: "https://www.luogu.com.cn/record/list?user=123456",
      platform: "LUOGU",
      verifier: "v".repeat(43),
      grant: PLUGIN_GRANT,
    })

    expect(result.attemptedOrigins).toEqual(["https://www.luogu.com.cn"])
    expect(postMessage.mock.calls[0][0].type).toBe("jufe-algo:plugin-pkce")
    expect(postMessage.mock.calls[1][0].type).toBe("jufe-algo:plugin-claim")
    expect(postMessage.mock.calls[1][0].claim_code).toBe(PLUGIN_GRANT.claim_code)
    expect(postMessage.mock.calls[0][1]).toBe("https://www.luogu.com.cn")
  })
})
