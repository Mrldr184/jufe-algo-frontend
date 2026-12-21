import { describe, expect, it, vi } from "vitest"

import {
  buildPluginAuthorizeCodeRequest,
  buildPluginAuthorizedMessage,
  buildPluginDeniedMessage,
  evaluatePluginAuthorizationMessage,
  evaluatePluginDeniedMessage,
  formatPluginDate,
  formatPluginDateTime,
  isAllowedPluginOpenerOrigin,
  isPluginAuthorizedPayload,
  isPluginDeniedPayload,
  isPluginPlatform,
  normalizePluginOrigin,
  normalizePluginAuthorization,
  normalizePluginAuthorizationList,
  normalizePluginAuthorizeCodeResult,
  normalizePluginPlatform,
  parsePluginAuthorizeQuery,
  pluginAuthorizationStatus,
  pluginAuthorizationStatusLabel,
  PLUGIN_ERROR_CODES,
  PLUGIN_AUTH_ORIGIN,
  PLUGIN_SCOPE,
  postPluginMessage,
  resolvePluginOpenerOrigins,
  toUnixSeconds,
} from "../pluginSync"

const CHALLENGE = "A".repeat(43)

const validQuery = (overrides: Record<string, string> = {}): Record<string, string> => ({
  state: "state-abcdefghijklmnop",
  code_challenge: CHALLENGE,
  code_challenge_method: "S256",
  platform: "LuoGu",
  oj_uid: "123456",
  client_kind: "userscript",
  client_version: "2.1.0",
  risk_version: "2026-12-04-v1",
  scope: PLUGIN_SCOPE,
  ...overrides,
})

describe("pluginSync.parsePluginAuthorizeQuery", () => {
  it("解析合法 query（Record）并归一字段名", () => {
    const result = parsePluginAuthorizeQuery(validQuery())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.params).toEqual({
      state: "state-abcdefghijklmnop",
      codeChallenge: CHALLENGE,
      codeChallengeMethod: "S256",
      platform: "LuoGu",
      ojUid: "123456",
      clientKind: "userscript",
      clientVersion: "2.1.0",
      riskVersion: "2026-12-04-v1",
      scope: PLUGIN_SCOPE,
      openerOrigin: "",
    })
  })

  it("读取 origin 参数（脚本传入的运行页 origin，供授权页计算 targetOrigin）", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ origin: "https://www.luogu.com.cn" }))
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.params.openerOrigin).toBe("https://www.luogu.com.cn")
  })

  it("兼容 URLSearchParams 与平台大小写", () => {
    const params = new URLSearchParams(validQuery({ platform: "qoj", oj_uid: "alice" }))
    const result = parsePluginAuthorizeQuery(params)
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.params.platform).toBe("QOJ")
    expect(result.params.ojUid).toBe("alice")
  })

  it("缺 state 时返回 INVALID_STATE 且保留原始 state（空串）", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ state: "" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidState)
    expect(result.state).toBe("")
  })

  it("state 过短（<16）时拒绝，且保留原始 state 供回传", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ state: "too-short" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidState)
    expect(result.state).toBe("too-short")
  })

  it("平台不受支持时返回 INVALID_PLATFORM", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ platform: "LeetCode" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidPlatform)
    expect(result.state).toBe("state-abcdefghijklmnop")
  })

  it("code_challenge 不是 43 位 base64url 时返回 INVALID_PKCE_CHALLENGE", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ code_challenge: "short" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidPkceChallenge)
  })

  it("code_challenge_method 不是 S256 时返回 INVALID_PKCE_CHALLENGE", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ code_challenge_method: "plain" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidPkceChallenge)
  })

  it("缺 oj_uid 时返回 CONNECT_REQUIRED（提示先绑定账号）", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ oj_uid: "" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.connectRequired)
  })

  it("洛谷 oj_uid 非数字时返回 INVALID_OJ_UID", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ platform: "LuoGu", oj_uid: "alice" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidOjUid)
  })

  it("AtCoder 授权：平台归一为 AtCoder，用户名接受字母数字下划线，非法字符拒绝", () => {
    const ok = parsePluginAuthorizeQuery(validQuery({ platform: "AtCoder", oj_uid: "chokudai" }))
    expect(ok.ok).toBe(true)
    if (!ok.ok) return
    expect(ok.params.platform).toBe("AtCoder")
    expect(ok.params.ojUid).toBe("chokudai")
    const bad = parsePluginAuthorizeQuery(validQuery({ platform: "ATCODER", oj_uid: "bad-name" }))
    expect(bad.ok).toBe(false)
    if (bad.ok) return
    expect(bad.code).toBe(PLUGIN_ERROR_CODES.invalidOjUid)
  })

  it("QOJ oj_uid 含非法字符时返回 INVALID_OJ_UID", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ platform: "QOJ", oj_uid: "alice-x" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidOjUid)
  })

  it("client_kind 非 userscript 时返回 INVALID_CLIENT_KIND", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ client_kind: "app" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidClientKind)
  })

  it("client_version 非法时返回 INVALID_CLIENT_VERSION", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ client_version: "" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidClientVersion)
  })

  it("risk_version 缺失时返回 RISK_VERSION_MISMATCH", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ risk_version: "" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.riskVersionMismatch)
  })

  it("scope 不是 oj.sync 时返回 INVALID_SCOPE", () => {
    const result = parsePluginAuthorizeQuery(validQuery({ scope: "all" }))
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.code).toBe(PLUGIN_ERROR_CODES.invalidScope)
  })

  it("数组型 query 取第一个值", () => {
    const result = parsePluginAuthorizeQuery({ ...validQuery(), platform: ["LuoGu", "QOJ"] })
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.params.platform).toBe("LuoGu")
  })
})

describe("pluginSync 请求体与回传消息", () => {
  it("authorize-code 请求体带 riskAccepted=true 且字段齐全", () => {
    const parsed = parsePluginAuthorizeQuery(validQuery())
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(buildPluginAuthorizeCodeRequest(parsed.params)).toEqual({
      platform: "LuoGu",
      ojUid: "123456",
      clientKind: "userscript",
      clientVersion: "2.1.0",
      codeChallenge: CHALLENGE,
      codeChallengeMethod: "S256",
      state: "state-abcdefghijklmnop",
      riskAccepted: true,
      riskVersion: "2026-12-04-v1",
      scope: "oj.sync",
    })
  })

  it("授权成功 / 取消消息类型与载荷符合脚本契约", () => {
    expect(buildPluginAuthorizedMessage("s1", "code-1")).toEqual({
      type: "jufe.sync.authorized",
      state: "s1",
      code: "code-1",
    })
    expect(buildPluginDeniedMessage("s1", "USER_CANCELLED")).toEqual({
      type: "jufe.sync.denied",
      state: "s1",
      code: "USER_CANCELLED",
    })
  })

  it("无 opener / 非法 targetOrigin 时不发送并返回 false", () => {
    const postMessage = vi.fn()
    const target = { postMessage }
    expect(postPluginMessage(null, buildPluginDeniedMessage("s", "X"), "https://a.cn")).toBe(false)
    expect(postPluginMessage(undefined, buildPluginDeniedMessage("s", "X"), "https://a.cn")).toBe(
      false,
    )
    expect(postPluginMessage(target, buildPluginDeniedMessage("s", "X"), "")).toBe(false)
    expect(postPluginMessage(target, buildPluginDeniedMessage("s", "X"), "null")).toBe(false)
    expect(postPluginMessage(target, buildPluginDeniedMessage("s", "X"), "*")).toBe(false)
    expect(postMessage).not.toHaveBeenCalled()
  })

  it("authorize-code 响应归一化：兼容顶层 / snake_case / 空响应", () => {
    expect(
      normalizePluginAuthorizeCodeResult({
        code: "code-1",
        state: "state-1",
        expiresAt: 123,
        scope: "oj.sync",
      }),
    ).toEqual({ code: "code-1", state: "state-1", expiresAt: 123, scope: "oj.sync" })
    expect(
      normalizePluginAuthorizeCodeResult({
        code: "code-2",
        state: "state-2",
        expires_at: "456",
        scope: "oj.sync",
      }),
    ).toEqual({ code: "code-2", state: "state-2", expiresAt: 456, scope: "oj.sync" })
    expect(normalizePluginAuthorizeCodeResult(null)).toEqual({
      code: "",
      state: "",
      expiresAt: 0,
      scope: "",
    })
  })

  it("有 opener 时用精确 origin 发送消息", () => {
    const postMessage = vi.fn()
    const message = buildPluginAuthorizedMessage("s1", "code-1")
    expect(postPluginMessage({ postMessage }, message, "https://47.98.117.254")).toBe(true)
    expect(postMessage).toHaveBeenCalledWith(message, "https://47.98.117.254")
  })
})

describe("pluginSync 设备列表归一化", () => {
  const now = 1_800_000_000

  it("兼容 camelCase 字段", () => {
    const item = normalizePluginAuthorization(
      {
        id: 7,
        provider: "luogu",
        platform: "LuoGu",
        ojUid: "123456",
        clientVersion: "2.1.0",
        acceptedAt: now - 100,
        expiresAt: now + 100,
        lastUsedAt: now - 10,
      },
      now,
    )
    expect(item.platformLabel).toBe("洛谷")
    expect(item.ojUid).toBe("123456")
    expect(item.status).toBe("active")
    expect(item.lastUsedAt).toBe(now - 10)
  })

  it("兼容 snake_case 与字符串 / RFC3339 时间戳", () => {
    const item = normalizePluginAuthorization(
      {
        id: "9",
        provider: "qoj",
        platform: "QOJ",
        oj_uid: "alice",
        client_version: "2.1.0",
        accepted_at: String(now - 100),
        expires_at: "2030-01-01T00:00:00Z",
        last_used_at: "0",
      },
      now,
    )
    expect(item.id).toBe(9)
    expect(item.ojUid).toBe("alice")
    expect(item.clientVersion).toBe("2.1.0")
    expect(item.acceptedAt).toBe(now - 100)
    expect(item.expiresAt).toBe(Date.parse("2030-01-01T00:00:00Z") / 1000)
    expect(item.lastUsedAt).toBe(0)
    expect(item.status).toBe("active")
  })

  it("过期 / 已撤销状态推导", () => {
    const base = {
      id: 1,
      provider: "luogu",
      platform: "LuoGu",
      ojUid: "1",
      clientVersion: "2.1.0",
      acceptedAt: now - 1000,
      lastUsedAt: 0,
    }
    expect(pluginAuthorizationStatus({ expiresAt: now - 1, revokedAt: 0 }, now)).toBe("expired")
    expect(pluginAuthorizationStatus({ expiresAt: now + 1, revokedAt: now - 5 }, now)).toBe(
      "revoked",
    )
    expect(normalizePluginAuthorization({ ...base, expiresAt: now - 1 }, now).status).toBe(
      "expired",
    )
    expect(
      normalizePluginAuthorization({ ...base, expiresAt: now + 1, revokedAt: now - 5 }, now).status,
    ).toBe("revoked")
    expect(pluginAuthorizationStatusLabel("active")).toBe("生效中")
    expect(pluginAuthorizationStatusLabel("expired")).toBe("已过期")
    expect(pluginAuthorizationStatusLabel("revoked")).toBe("已撤销")
  })

  it("列表归一化过滤非对象项并保持顺序", () => {
    const list = normalizePluginAuthorizationList(
      [
        { id: 2, platform: "QOJ", ojUid: "b", expiresAt: now + 10 },
        null,
        "junk",
        { id: 1, platform: "LuoGu", ojUid: "a", expiresAt: now + 10 },
      ],
      now,
    )
    expect(list.map((item) => item.id)).toEqual([2, 1])
    expect(normalizePluginAuthorizationList(null)).toEqual([])
  })

  it("平台归一与判断", () => {
    expect(normalizePluginPlatform("luogu")).toBe("LuoGu")
    expect(normalizePluginPlatform("QOJ")).toBe("QOJ")
    expect(normalizePluginPlatform("AtCoder")).toBe("AtCoder")
    expect(normalizePluginPlatform("atcoder")).toBe("AtCoder")
    expect(normalizePluginPlatform("LeetCode")).toBeNull()
    expect(isPluginPlatform("LuoGu")).toBe(true)
    expect(isPluginPlatform("AtCoder")).toBe(true)
    expect(isPluginPlatform("LeetCode")).toBe(false)
  })

  it("时间格式化与时间戳归一", () => {
    expect(toUnixSeconds(0)).toBe(0)
    expect(toUnixSeconds(-1)).toBe(0)
    expect(toUnixSeconds("1710000000")).toBe(1710000000)
    expect(toUnixSeconds("not-a-time")).toBe(0)
    expect(formatPluginDate(0)).toBe("—")
    expect(formatPluginDate(now)).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(formatPluginDateTime(0, "未使用")).toBe("未使用")
    expect(formatPluginDateTime(now)).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
  })
})

describe("pluginSync opener origin（F6：postMessage targetOrigin 方向修复）", () => {
  it("query.origin 命中白名单时优先使用", () => {
    const resolved = resolvePluginOpenerOrigins({
      openerOrigin: "https://www.luogu.com.cn",
      referrer: "https://qoj.ac/",
      platform: "LuoGu",
    })
    expect(resolved.source).toBe("query")
    expect(resolved.candidates).toEqual(["https://www.luogu.com.cn"])
  })

  it("query.origin 非法时回退到 document.referrer 的 origin", () => {
    const resolved = resolvePluginOpenerOrigins({
      openerOrigin: "https://evil.example",
      referrer: "https://www.luogu.com.cn/record/list?user=1",
      platform: "LuoGu",
    })
    expect(resolved.source).toBe("referrer")
    expect(resolved.origin).toBe("https://www.luogu.com.cn")
    expect(resolved.candidates).toEqual(["https://www.luogu.com.cn"])
  })

  it("query 与 referrer 都不可用时回退到平台候选列表", () => {
    const luogu = resolvePluginOpenerOrigins({
      openerOrigin: "",
      referrer: "",
      platform: "LuoGu",
    })
    expect(luogu.source).toBe("candidates")
    expect(luogu.candidates).toEqual(["https://www.luogu.com.cn", "https://luogu.com.cn"])

    const qoj = resolvePluginOpenerOrigins({ platform: "QOJ" })
    expect(qoj.source).toBe("candidates")
    expect(qoj.candidates).toEqual(["https://qoj.ac"])

    const atcoder = resolvePluginOpenerOrigins({ platform: "AtCoder" })
    expect(atcoder.source).toBe("candidates")
    expect(atcoder.candidates).toEqual(["https://atcoder.jp"])
  })

  it("平台未知且无可用 origin 时返回空候选（页面据此报错，不静默）", () => {
    const resolved = resolvePluginOpenerOrigins({ openerOrigin: "https://evil.example" })
    expect(resolved.source).toBe("none")
    expect(resolved.candidates).toEqual([])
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
})

describe("pluginSync 授权消息接收判定（F7：origin+state 即可接受，source 只作加分）", () => {
  const expectedState = "state-abcdefghijklmnop"
  const popup = { name: "popup" }
  const authorizedEvent = (overrides: Record<string, unknown> = {}) => ({
    origin: PLUGIN_AUTH_ORIGIN,
    source: popup,
    data: { type: "jufe.sync.authorized", state: expectedState, code: "code-1" },
    ...overrides,
  })

  it("①合法消息：origin 正确 + state 匹配 + 载荷合法 → 接受且 source 匹配", () => {
    const verdict = evaluatePluginAuthorizationMessage({
      event: authorizedEvent(),
      expectedState,
      expectedSource: popup,
    })
    expect(verdict).toEqual({ accept: true, sourceMatched: true, reason: "ok" })
  })

  it("②state 不匹配 → 拒绝", () => {
    const verdict = evaluatePluginAuthorizationMessage({
      event: authorizedEvent({
        data: { type: "jufe.sync.authorized", state: "another-state-123456", code: "code-1" },
      }),
      expectedState,
      expectedSource: popup,
    })
    expect(verdict.accept).toBe(false)
    expect(verdict.reason).toBe("state_mismatch")
  })

  it("③类型/载荷不对（denied 或 code 为空）→ 拒绝", () => {
    for (const data of [
      { type: "jufe.sync.denied", state: expectedState, code: "USER_CANCELLED" },
      { type: "jufe.sync.authorized", state: expectedState, code: "" },
      null,
    ]) {
      const verdict = evaluatePluginAuthorizationMessage({
        event: authorizedEvent({ data }),
        expectedState,
        expectedSource: popup,
      })
      expect(verdict.accept).toBe(false)
      expect(verdict.reason).toBe("invalid_payload")
    }
  })

  it("④origin 不对 → 拒绝（即便是合法载荷）", () => {
    for (const origin of ["https://evil.example", "https://47.98.117.254.evil.example", ""]) {
      const verdict = evaluatePluginAuthorizationMessage({
        event: authorizedEvent({ origin }),
        expectedState,
        expectedSource: popup,
      })
      expect(verdict.accept).toBe(false)
      expect(verdict.reason).toBe("origin_mismatch")
    }
  })

  it("⑤source 不等于 popup 但其余正确 → 仍接受（Tampermonkey 沙箱场景），sourceMatched=false", () => {
    const verdict = evaluatePluginAuthorizationMessage({
      event: authorizedEvent({ source: { name: "other-window" } }),
      expectedState,
      expectedSource: popup,
    })
    expect(verdict).toEqual({ accept: true, sourceMatched: false, reason: "ok" })
    // 未传 expectedSource 时视为匹配（不做 source 校验）
    expect(evaluatePluginAuthorizationMessage({ event: authorizedEvent(), expectedState })).toEqual(
      { accept: true, sourceMatched: true, reason: "ok" },
    )
  })

  it("denied 判定：origin + state 正确即接受，state 不符/来源不对拒绝", () => {
    const denied = (overrides: Record<string, unknown> = {}) => ({
      origin: PLUGIN_AUTH_ORIGIN,
      source: popup,
      data: { type: "jufe.sync.denied", state: expectedState, code: "USER_CANCELLED" },
      ...overrides,
    })
    expect(evaluatePluginDeniedMessage({ event: denied(), expectedState })).toEqual({
      accept: true,
      reason: "ok",
    })
    expect(
      evaluatePluginDeniedMessage({
        event: denied({
          data: { type: "jufe.sync.denied", state: "other-state-1234567", code: "X" },
        }),
        expectedState,
      }).reason,
    ).toBe("state_mismatch")
    expect(
      evaluatePluginDeniedMessage({
        event: denied({ origin: "https://evil.example" }),
        expectedState,
      }).reason,
    ).toBe("origin_mismatch")
    // denied 不再要求 source 等于 popup
    expect(
      evaluatePluginDeniedMessage({ event: denied({ source: { name: "other" } }), expectedState })
        .accept,
    ).toBe(true)
  })

  it("载荷判定函数边界", () => {
    expect(isPluginAuthorizedPayload({ type: "jufe.sync.authorized", state: "s", code: "c" })).toBe(
      true,
    )
    expect(isPluginAuthorizedPayload({ type: "jufe.sync.authorized", state: "", code: "c" })).toBe(
      false,
    )
    expect(isPluginDeniedPayload({ type: "jufe.sync.denied", state: "s", code: "" })).toBe(true)
    expect(isPluginDeniedPayload({ type: "jufe.sync.authorized", state: "s", code: "c" })).toBe(
      false,
    )
  })
})
