import { describe, expect, it, vi } from "vitest"

import {
  buildPluginClaimMessage,
  buildPluginPkceMessage,
  isAllowedPluginOpenerOrigin,
  normalizePluginOrigin,
  postPluginMessage,
  postPluginMessagesToOpener,
  resolvePluginOpenerOrigins,
  resolvePluginOpenerOriginsFromContext,
} from "../pluginBridge"
import { PLUGIN_MESSAGE_CLAIM, PLUGIN_MESSAGE_PKCE } from "../../../../packages/oj-protocol/src"
import { PLUGIN_PLATFORMS, PLUGIN_SITE_ORIGINS } from "../catalog"

describe("pluginBridge 授权页 → 插件消息（发给 opener，不是本站）", () => {
  const verifier = "v".repeat(43)
  const claimCode = "c".repeat(20)

  it("PKCE 消息：类型与插件 auth.ts 一致，平台统一大写", () => {
    expect(buildPluginPkceMessage("LUOGU", verifier)).toEqual({
      type: PLUGIN_MESSAGE_PKCE,
      platform: "LUOGU",
      code_verifier: verifier,
    })
    expect(buildPluginPkceMessage("QOJ", verifier).platform).toBe("QOJ")
    expect(PLUGIN_MESSAGE_PKCE).toBe("jufe-algo:plugin-pkce")
  })

  it("领取码消息：仅在有 expires_at 时带该字段", () => {
    expect(buildPluginClaimMessage("LUOGU", claimCode)).toEqual({
      type: PLUGIN_MESSAGE_CLAIM,
      platform: "LUOGU",
      claim_code: claimCode,
    })
    expect(buildPluginClaimMessage("QOJ", claimCode, "2026-12-09T00:02:00Z").expires_at).toBe(
      "2026-12-09T00:02:00Z",
    )
    expect(PLUGIN_MESSAGE_CLAIM).toBe("jufe-algo:plugin-claim")
  })

  it("从页面上下文解析 targetOrigin：query.origin 优先，其次 referrer，最后平台候选", () => {
    const fromQuery = resolvePluginOpenerOriginsFromContext({
      search: "?origin=https%3A%2F%2Fwww.luogu.com.cn",
      referrer: "https://qoj.ac/submissions",
      platform: "LUOGU",
    })
    expect(fromQuery.source).toBe("query")
    expect(fromQuery.candidates).toEqual(["https://www.luogu.com.cn"])

    const fromReferrer = resolvePluginOpenerOriginsFromContext({
      search: "?origin=https%3A%2F%2Fevil.example",
      referrer: "https://qoj.ac/submissions",
      platform: "QOJ",
    })
    expect(fromReferrer.source).toBe("referrer")
    expect(fromReferrer.candidates).toEqual(["https://qoj.ac"])

    const fromCandidates = resolvePluginOpenerOriginsFromContext({ platform: "LUOGU" })
    expect(fromCandidates.source).toBe("candidates")
    expect(fromCandidates.candidates).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
  })

  it("本站 origin 永远不会成为 targetOrigin（白名单外的一律忽略）", () => {
    const resolution = resolvePluginOpenerOriginsFromContext({
      search: "?origin=https%3A%2F%2F47.98.117.254",
      referrer: "https://47.98.117.254/plugin/authorize",
      platform: "LUOGU",
    })
    expect(resolution.candidates).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
    expect(resolution.candidates).not.toContain("https://47.98.117.254")
  })

  it("候选表来自共享协议的站点 origins（新增平台只改一处）", () => {
    for (const platform of PLUGIN_PLATFORMS) {
      const resolved = resolvePluginOpenerOriginsFromContext({ platform })
      expect(resolved.source).toBe("candidates")
      expect(resolved.candidates).toEqual([...PLUGIN_SITE_ORIGINS[platform]])
    }
  })

  it("批量投递：逐候选 origin 发送、去重、跳过白名单外/通配", () => {
    const postMessage = vi.fn()
    const target = { postMessage }
    const messages = [
      buildPluginPkceMessage("LUOGU", verifier),
      buildPluginClaimMessage("LUOGU", claimCode),
    ]
    const result = postPluginMessagesToOpener(target, messages, [
      "https://www.luogu.com.cn",
      "https://www.luogu.com.cn",
      "https://47.98.117.254",
      "*",
      "https://luogu.com.cn",
    ])
    expect(result.attemptedOrigins).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
    expect(result.postedOrigins).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
    expect(postMessage.mock.calls).toEqual([
      [messages[0], "https://www.luogu.com.cn"],
      [messages[1], "https://www.luogu.com.cn"],
      [messages[0], "https://luogu.com.cn"],
      [messages[1], "https://luogu.com.cn"],
    ])
  })

  it("没有 opener / 没有候选时不发送（不静默换成其他 origin）", () => {
    const postMessage = vi.fn()
    const messages = [buildPluginPkceMessage("LUOGU", verifier)]
    expect(postPluginMessagesToOpener(null, messages, ["https://www.luogu.com.cn"])).toEqual({
      attemptedOrigins: [],
      postedOrigins: [],
    })
    expect(postPluginMessagesToOpener({ postMessage }, messages, []).attemptedOrigins).toEqual([])
    expect(postMessage).not.toHaveBeenCalled()
  })
})

describe("pluginBridge opener origin 解析", () => {
  it("query.origin 命中白名单时优先使用", () => {
    const resolved = resolvePluginOpenerOrigins({
      openerOrigin: "https://www.luogu.com.cn",
      referrer: "https://qoj.ac/",
      platform: "LUOGU",
    })
    expect(resolved.source).toBe("query")
    expect(resolved.candidates).toEqual(["https://www.luogu.com.cn"])
  })

  it("query.origin 非法时回退到 document.referrer 的 origin", () => {
    const resolved = resolvePluginOpenerOrigins({
      openerOrigin: "https://evil.example",
      referrer: "https://www.luogu.com.cn/record/list?user=1",
      platform: "LUOGU",
    })
    expect(resolved.source).toBe("referrer")
    expect(resolved.origin).toBe("https://www.luogu.com.cn")
    expect(resolved.candidates).toEqual(["https://www.luogu.com.cn"])
  })

  it("query 与 referrer 都不可用时回退到平台候选列表", () => {
    const luogu = resolvePluginOpenerOrigins({
      openerOrigin: "",
      referrer: "",
      platform: "LUOGU",
    })
    expect(luogu.source).toBe("candidates")
    expect(luogu.candidates).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])

    const qoj = resolvePluginOpenerOrigins({ platform: "QOJ" })
    expect(qoj.source).toBe("candidates")
    expect(qoj.candidates).toEqual(["https://qoj.ac"])

    const atcoder = resolvePluginOpenerOrigins({ platform: "ATCODER" })
    expect(atcoder.source).toBe("candidates")
    expect(atcoder.candidates).toEqual(["https://atcoder.jp"])
  })

  it("平台未知且无可用 origin 时返回空候选（页面据此报错，不静默）", () => {
    const resolved = resolvePluginOpenerOrigins({ openerOrigin: "https://evil.example" })
    expect(resolved.source).toBe("none")
    expect(resolved.candidates).toEqual([])
  })

  it("模板方式的平台写法归一为规范键后再取候选", () => {
    const resolved = resolvePluginOpenerOriginsFromContext({ platform: " luogu " })
    expect(resolved.candidates).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])
    expect(resolvePluginOpenerOriginsFromContext({ platform: "CODEFORCES" }).candidates).toEqual([])
  })

  it("origin 归一化与白名单精确匹配（拒绝前缀/伪装域/非 http(s)）", () => {
    expect(normalizePluginOrigin("https://www.luogu.com.cn/")).toBe("https://www.luogu.com.cn")
    expect(normalizePluginOrigin("not-a-url")).toBe("")
    expect(normalizePluginOrigin("")).toBe("")
    expect(isAllowedPluginOpenerOrigin("https://www.luogu.com.cn")).toBe(true)
    expect(isAllowedPluginOpenerOrigin("https://luogu.com.cn/")).toBe(true)
    expect(isAllowedPluginOpenerOrigin("https://qoj.ac")).toBe(true)
    expect(isAllowedPluginOpenerOrigin("https://atcoder.jp")).toBe(true)
    expect(isAllowedPluginOpenerOrigin("https://atcoder.jp.evil.example")).toBe(false)
    expect(isAllowedPluginOpenerOrigin("http://atcoder.jp")).toBe(false)
    expect(isAllowedPluginOpenerOrigin("https://www.luogu.com.cn.evil.example")).toBe(false)
    expect(isAllowedPluginOpenerOrigin("http://www.luogu.com.cn")).toBe(false)
    expect(isAllowedPluginOpenerOrigin("https://47.98.117.254")).toBe(false)
    expect(isAllowedPluginOpenerOrigin("javascript:alert(1)")).toBe(false)
  })

  it("单条投递拒绝空/通配/非法 targetOrigin，有 opener 时用精确 origin 发送", () => {
    const postMessage = vi.fn()
    const target = { postMessage }
    const message = buildPluginPkceMessage("LUOGU", "v".repeat(43))
    expect(postPluginMessage(null, message, "https://www.luogu.com.cn")).toBe(false)
    expect(postPluginMessage(undefined, message, "https://www.luogu.com.cn")).toBe(false)
    for (const bad of ["", "null", "*"]) {
      expect(postPluginMessage(target, message, bad)).toBe(false)
    }
    expect(postMessage).not.toHaveBeenCalled()
    expect(postPluginMessage(target, message, "https://www.luogu.com.cn")).toBe(true)
    expect(postMessage).toHaveBeenCalledWith(message, "https://www.luogu.com.cn")
  })
})
