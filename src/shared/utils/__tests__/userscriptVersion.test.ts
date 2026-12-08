import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * 油猴脚本版本三处一致 + 关键契约常量守护。
 *
 * 脚本是上游构建产物（只改常量），版本号散落在三个地方：
 *   1) public/userscript/jufe-algo-sync.meta.js 的 @version（Tampermonkey 自动更新的单一版本源）
 *   2) public/userscript/jufe-algo-sync.user.js 的 @version（安装时的元数据）
 *   3) .user.js 内 CLIENT_VERSION（随同步请求上报给服务端）
 * 任何一处漏改都会导致「自动更新不触发」或「服务端版本校验失败」，所以用单测锁死。
 */

const readScript = (name: string): string =>
  // 注意：happy-dom 环境会替换全局 URL，new URL(相对路径, file:) 会解析到盘符根；
  // 这里用 node:path 显式从本文件目录上溯到仓库根的 public/userscript/。
  readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), "../../../../public/userscript", name),
    "utf8",
  )

const USER_JS = readScript("jufe-algo-sync.user.js")
const META_JS = readScript("jufe-algo-sync.meta.js")

/** 取 UserScript 元数据块里的 @version */
const metadataVersion = (source: string): string => {
  const match = /^\/\/ @version\s+(\S+)/m.exec(source)
  if (!match) throw new Error("缺少 @version 元数据")
  return match[1]
}

/** 取脚本内 CLIENT_VERSION */
const clientVersion = (source: string): string => {
  const match = /var CLIENT_VERSION = "([^"]+)"/.exec(source)
  if (!match) throw new Error("缺少 CLIENT_VERSION")
  return match[1]
}

describe("userscript 版本一致性", () => {
  it("meta.js / user.js / CLIENT_VERSION 三处版本一致", () => {
    const metaVersion = metadataVersion(META_JS)
    const userVersion = metadataVersion(USER_JS)
    const runtimeVersion = clientVersion(USER_JS)
    expect(metaVersion).toMatch(/^\d+\.\d+\.\d+$/)
    expect(userVersion).toBe(metaVersion)
    expect(runtimeVersion).toBe(metaVersion)
  })

  it("meta.js 只包含元数据块（不含脚本正文）", () => {
    expect(META_JS.trimEnd().endsWith("// ==/UserScript==")).toBe(true)
    expect(META_JS.split("\n").length).toBeLessThan(30)
  })
})

describe("userscript 关键契约常量", () => {
  it("API base 与授权页指向线上站点", () => {
    expect(USER_JS).toContain('var DEFAULT_API_BASE = "https://47.98.117.254";')
    expect(USER_JS).toContain('var JUFE_AUTH_ORIGIN = "https://47.98.117.254";')
    expect(USER_JS).toContain("/plugin/sync/authorize?")
  })

  it("所有后端端点都以 /api/ 开头且路径符合 v5 契约", () => {
    const endpoints = [
      "/api/user/plugin/luogu/authorize-code",
      "/api/user/plugin/luogu/token",
      "/api/user/plugin/luogu/authorizations",
      "/api/user/plugin/luogu/revoke",
      "/api/core/spider/luogu-sync/start",
      "/api/core/spider/luogu-sync/status",
      "/api/core/spider/luogu-sync/page",
    ]
    for (const endpoint of endpoints) {
      expect(USER_JS).toContain(endpoint)
      expect(endpoint.startsWith("/api/")).toBe(true)
    }
  })

  it("插件鉴权 Header 使用 JUFE 前缀（与后端 B3 一致）", () => {
    expect(USER_JS).toContain('"X-Jufe-Plugin-Token"')
    expect(USER_JS).toContain('"X-Jufe-Sync-Session"')
    expect(USER_JS).not.toContain("X-GoAlgo")
  })

  it("风险协议版本与后端常量一致，scope 固定 oj.sync", () => {
    expect(USER_JS).toContain('var RISK_VERSION = "2026-12-04-v1";')
    expect(USER_JS).toContain('"oj.sync"')
    expect(USER_JS).not.toContain('"luogu.sync"')
  })

  it("postMessage 消息类型与授权页一致", () => {
    expect(USER_JS).toContain('"jufe.sync.authorized"')
    expect(USER_JS).toContain('"jufe.sync.denied"')
  })

  it("D14：脚本不读取 document.cookie", () => {
    expect(USER_JS).not.toContain("document.cookie")
    expect(USER_JS).not.toContain("_uid=")
  })

  it("不再残留旧 GoAlgo 品牌 / 域名 / GM 存储前缀", () => {
    expect(USER_JS.toLowerCase()).not.toContain("goalgo")
    expect(USER_JS).not.toContain("zhiyuansofts")
    expect(USER_JS).toContain('"jufe.')
  })

  it("@match / @connect / 更新地址指向新站点", () => {
    for (const match of [
      "// @match        https://www.luogu.com.cn/*",
      "// @match        https://luogu.com.cn/*",
      "// @match        https://qoj.ac/*",
    ]) {
      expect(META_JS).toContain(match)
      expect(USER_JS).toContain(match)
    }
    expect(META_JS).toContain(
      "// @updateURL    https://47.98.117.254/userscript/jufe-algo-sync.meta.js",
    )
    expect(META_JS).toContain(
      "// @downloadURL  https://47.98.117.254/userscript/jufe-algo-sync.user.js",
    )
    expect(META_JS).toContain("// @connect      47.98.117.254")
    expect(META_JS).toContain("// @connect      qoj.ac")
    expect(META_JS).toContain("// @connect      www.luogu.com.cn")
  })

  it("授权消息接收放宽（F7）：origin+state 决定，不再硬校验 event.source", () => {
    expect(USER_JS).toContain("function evaluateAuthorizationMessage(options, event)")
    expect(USER_JS).toContain("event.origin !== expectedOrigin")
    expect(USER_JS).toContain("sourceMatched")
    expect(USER_JS).not.toContain("event.source !== options.expectedSource")
    expect(USER_JS).not.toContain("event.source !== popup")
  })

  it("弹窗每次使用唯一 window name（F7：避免复用旧弹窗导致 opener 指向旧页面）", () => {
    expect(USER_JS).toContain('"jufe-authorize-" + Math.random()')
    expect(USER_JS).not.toContain('"jufe-luogu-authorize"')
  })

  it("授权码轮询兜底（F9）：claim-code 端点与轮询参数存在", () => {
    expect(USER_JS).toContain('claimCode: "/api/user/plugin/luogu/claim-code"')
    expect(USER_JS).toContain("async claimCode(state)")
    expect(USER_JS).toContain("var AUTHORIZE_POLL_INTERVAL_MS = 1500;")
    expect(USER_JS).toContain("var AUTHORIZE_POLL_BACKOFF_MS = 3000;")
    expect(USER_JS).toContain("var AUTHORIZE_POLL_TIMEOUT_MS = 120000;")
    expect(USER_JS).toContain("var AUTHORIZE_POLL_MAX_ATTEMPTS = 60;")
    expect(USER_JS).toContain("attempt.popup.closed")
    expect(USER_JS).toContain("let closedGrace = 0;")
    expect(USER_JS).toContain("error.status === 400")
    expect(USER_JS).toContain("settleAttempt")
  })

  it("授权页 query 带 opener origin（F6：供授权页计算 postMessage targetOrigin）", () => {
    expect(USER_JS).toContain("origin: options.window.location.origin")
  })

  it("自动同步保留 0~12 小时档位（0=关闭，默认 6）", () => {
    expect(USER_JS).toContain("var DEFAULT_AUTO_SYNC_HOURS = 6;")
    expect(USER_JS).toContain("value >= 0 && value <= 12")
  })
})
