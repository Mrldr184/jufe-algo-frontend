import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

/**
 * 油猴脚本构建产物守护（只留三条会随契约变化的断言）。
 *
 * 产物形态（IIFE / @match / 协议常量 / 下载地址）由
 * `node packages/userscript/build.mjs --check` 负责；这里只锁：
 * 产物版本与源码同源、v1 端点不回流、凭据只进 GM 存储。
 */

const scriptDir = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(scriptDir, "../../../..")
const readPublic = (name: string): string =>
  // 注意：happy-dom 环境会替换全局 URL，new URL(相对路径, file:) 会解析到盘符根；
  // 这里用 node:path 显式从本文件目录上溯到仓库根的 public/userscript/。
  readFileSync(resolve(repoRoot, "public/userscript", name), "utf8")

const USER_JS = readPublic("jufe-algo-sync.user.js")
const META_JS = readPublic("jufe-algo-sync.meta.js")

/** 源码版本（build.mjs 的 define 注入产物）。 */
const PACKAGE_VERSION: string = JSON.parse(
  readFileSync(resolve(repoRoot, "packages/userscript/package.json"), "utf8"),
).version

/** 取 UserScript 元数据块里的 @version */
const metadataVersion = (source: string): string => {
  const match = /^\/\/ @version\s+(\S+)/m.exec(source)
  if (!match) throw new Error("缺少 @version 元数据")
  return match[1]
}

describe("userscript 产物", () => {
  it("产物版本与 packages/userscript/package.json 同源", () => {
    const metaVersion = metadataVersion(META_JS)
    expect(metaVersion).toMatch(/^\d+\.\d+\.\d+$/)
    expect(metadataVersion(USER_JS)).toBe(metaVersion)
    expect(metaVersion).toBe(PACKAGE_VERSION)
  })

  it("不残留 v1 端点（v2 后端没有这些路由，线上会 404）", () => {
    for (const legacy of ["/api/user/plugin", "/api/core/spider"]) {
      expect(USER_JS).not.toContain(legacy)
      expect(META_JS).not.toContain(legacy)
    }
  })

  it("公共产物与当前源码协议一致：不含旧授权回传消息 / 废弃路由，使用共享协议的授权地址与消息", () => {
    const legacyMessagePrefix = ["jufe", "sync"].join(".")
    const legacyRoute = ["/plugin", "sync", "authorize"].join("/")
    const legacyPlatformNormalizer = ["normalizePlugin", "PlatformName"].join("")
    for (const legacy of [
      legacyMessagePrefix + ".authorized",
      legacyMessagePrefix + ".denied",
      legacyRoute,
      legacyPlatformNormalizer,
    ]) {
      expect(USER_JS).not.toContain(legacy)
      expect(META_JS).not.toContain(legacy)
    }
    // 共享协议包打包进产物：授权路径 / PKCE 消息 / 领取码消息 / 站点 origins / 同步上限
    expect(USER_JS).toContain('"/plugin/authorize"')
    expect(USER_JS).toContain('"jufe-algo:plugin-pkce"')
    expect(USER_JS).toContain('"jufe-algo:plugin-claim"')
    expect(USER_JS).toContain("var PLUGIN_SITE_ORIGINS = {")
    expect(USER_JS).toContain("var PLUGIN_LIMITS = {")
    expect(USER_JS).toContain("PLUGIN_SITE_ORIGINS[platform].includes(parsed.origin)")
    expect(USER_JS).toContain("PLUGIN_LIMITS[platform].maxPages")
    // 源码版本注入同时落到 banner 与脚本内部常量
    expect(USER_JS).toContain('var USERSCRIPT_VERSION = "' + PACKAGE_VERSION + '";')
  })

  it("凭据只进 GM 存储；不写 localStorage / Cookie（只读 _uid）", () => {
    expect(USER_JS).toContain('"jufe-algo.')
    expect(USER_JS).toMatch(/GM_(?:get|set|delete)Value/)
    expect(USER_JS).not.toMatch(/localStorage\s*\.\s*(?:get|set|remove)Item/)
    expect(USER_JS).toContain("document.cookie")
    expect(USER_JS).not.toMatch(/document\s*\.\s*cookie\s*=/)
  })
})
