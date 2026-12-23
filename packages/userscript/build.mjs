#!/usr/bin/env node
// =============================================================================
// packages/userscript/build.mjs — 油猴脚本构建（W3d-08 协议层先行）
//
// 用法与产物（默认绝不覆盖 public 产物）：
//   node packages/userscript/build.mjs              → packages/userscript/dist/jufe-algo-sync.user.js
//   node packages/userscript/build.mjs --release    → public/userscript/jufe-algo-sync.user.js
//                                                     + public/userscript/jufe-algo-sync.meta.js
//   node packages/userscript/build.mjs --check      → 构建到临时文件 + 断言，不碰 public、不留产物
//
// 为什么默认不写 public：
//   public/userscript/ 是已发布产物（当前 0.4.4）；默认构建留在 packages/userscript/dist/，
//   只有显式 --release 才覆盖 public 产物，避免本地构建误发布。
//
// 版本与 API 基址的单一配置源是 packages/userscript/package.json：
//   · version              → banner 的 @version + 请求体 client_version
//   · userscript.apiOrigin → banner 的 @namespace/@updateURL/@downloadURL/@connect + 默认 API 基址
// 二者通过 esbuild define 注入源码（src/config.ts），不把 package.json 打进产物。
//
// 实现说明：用 esbuild 的 CLI 可执行文件 + stdio:"inherit"，不用 JS API。
//   JS API 会用管道 stdio 拉起原生二进制，在受限环境（本机 Windows 沙箱）会 spawn EPERM；
//   CLI + inherit 既避开该限制，也让编译器告警直接落到终端。
// =============================================================================
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from "node:fs"
import { dirname, relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "../..")
const entry = resolve(here, "src/index.ts")
const packageJsonPath = resolve(here, "package.json")
const distDir = resolve(here, "dist")
const tempPath = resolve(distDir, ".build-jufe-algo-sync.user.js")
const distPath = resolve(distDir, "jufe-algo-sync.user.js")
const publicUserPath = resolve(repoRoot, "public/userscript/jufe-algo-sync.user.js")
const publicMetaPath = resolve(repoRoot, "public/userscript/jufe-algo-sync.meta.js")
const esbuildBin = resolve(repoRoot, "node_modules/esbuild/bin/esbuild")

const release = process.argv.includes("--release")
const checkOnly = process.argv.includes("--check")
const help = process.argv.includes("--help") || process.argv.includes("-h")
const knownArgs = new Set(["--release", "--check", "--help", "-h"])

let tempCreated = false
const cleanupTemp = () => {
  if (!tempCreated) return
  try {
    unlinkSync(tempPath)
  } catch {
    /* 临时文件已被清理 */
  }
  tempCreated = false
  try {
    rmdirSync(distDir)
  } catch {
    /* dist 非空（已有构建产物）或不存在，保留 */
  }
}
const fail = (message) => {
  cleanupTemp()
  console.error("[userscript] ERROR: " + message)
  process.exit(1)
}
const toDisplayPath = (absolute) => relative(repoRoot, absolute).split(sep).join("/")

if (help) {
  console.log("用法：node packages/userscript/build.mjs [--release | --check]")
  console.log("  默认      构建到 packages/userscript/dist/，不改动 public/userscript/")
  console.log("  --release 覆盖 public/userscript/ 的 .user.js 与 .meta.js（需先通过版本闸门）")
  console.log("  --check   只做构建与断言，不留产物（CI 安全）")
  process.exit(0)
}
for (const arg of process.argv.slice(2)) {
  if (!knownArgs.has(arg)) fail("未知参数 " + arg + "（可用：--release / --check / --help）")
}
if (release && checkOnly) fail("--release 与 --check 不能同时使用。")
if (!existsSync(entry)) fail("源码入口缺失：" + toDisplayPath(entry))
if (!existsSync(esbuildBin))
  fail("缺少 esbuild：" + toDisplayPath(esbuildBin) + "（先在仓库根跑 npm ci）")

// ── 1) 读取单一配置源并做形状校验 ───────────────────────────────────────────
let meta
try {
  meta = JSON.parse(readFileSync(packageJsonPath, "utf8"))
} catch (error) {
  fail("读取 package.json 失败：" + (error instanceof Error ? error.message : String(error)))
}

const version = typeof meta.version === "string" ? meta.version.trim() : ""
const versionMatch = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
if (!versionMatch)
  fail("package.json 的 version 必须是 x.y.z（当前：" + JSON.stringify(meta.version) + "）")
const parsedVersion = versionMatch.slice(1, 4).map(Number)

const apiOriginRaw = meta.userscript && meta.userscript.apiOrigin
if (typeof apiOriginRaw !== "string" || apiOriginRaw.trim() === "") {
  fail("package.json 缺少 userscript.apiOrigin（生产 API 基址，如 https://example.org）")
}
let apiUrl
try {
  apiUrl = new URL(apiOriginRaw.trim())
} catch {
  fail("userscript.apiOrigin 不是合法 URL：" + apiOriginRaw)
}
if (apiUrl.protocol !== "https:" && apiUrl.protocol !== "http:") {
  fail("userscript.apiOrigin 必须是 http(s) 地址：" + apiOriginRaw)
}
if (apiUrl.pathname !== "/" || apiUrl.search || apiUrl.hash) {
  fail("userscript.apiOrigin 只能写 origin（不要带路径/查询/锚点）：" + apiOriginRaw)
}
const apiOrigin = apiUrl.origin
const apiHost = apiUrl.host

// ── 2) banner（元数据与 oracle 0.1.5 对齐，@version 由 package.json 驱动）────
const banner = [
  "// ==UserScript==",
  "// @name         JUFE Algo OJ 同步",
  "// @name:zh-CN   JUFE Algo 同步插件",
  "// @name:en      JUFE Algo Sync Plugin",
  "// @namespace    " + apiOrigin,
  "// @version      " + version,
  "// @description  在当前洛谷、QOJ 或 AtCoder 登录态下手动同步提交记录到 JUFE Algo",
  "// @match        https://www.luogu.com.cn/*",
  "// @match        https://luogu.com.cn/*",
  "// @match        https://qoj.ac/*",
  "// @match        https://atcoder.jp/*",
  "// @noframes",
  "// @updateURL    " + apiOrigin + "/userscript/jufe-algo-sync.meta.js",
  "// @downloadURL  " + apiOrigin + "/userscript/jufe-algo-sync.user.js",
  "// @connect      " + apiHost,
  "// @connect      www.luogu.com.cn",
  "// @connect      qoj.ac",
  "// @connect      atcoder.jp",
  "// @grant        GM_getValue",
  "// @grant        GM_setValue",
  "// @grant        GM_deleteValue",
  "// @grant        GM_xmlhttpRequest",
  "// ==/UserScript==",
].join("\n")

// ── 3) esbuild CLI → 临时文件（断言通过后才决定落到哪）─────────────────────
mkdirSync(distDir, { recursive: true })
tempCreated = true
// esbuild 的 bin 有两种形态：npm 在 Windows 上装的是 `#!` JS shim（要用 node 执行），
// 在 Linux 上装的是原生 ELF（必须直接执行，交给 node 会按 JS 解析而崩）。按文件头判断。
const esbuildIsScript = readFileSync(esbuildBin).subarray(0, 2).toString() === "#!"
const esbuildArgs = [
  entry,
  "--bundle",
  "--format=iife",
  "--platform=browser",
  "--target=es2020",
  "--charset=utf8",
  "--legal-comments=none",
  "--log-level=warning",
  "--banner:js=" + banner,
  "--define:__JUFE_API_ORIGIN__=" + JSON.stringify(apiOrigin),
  "--define:__JUFE_USERSCRIPT_VERSION__=" + JSON.stringify(version),
  "--outfile=" + tempPath,
]
try {
  if (esbuildIsScript) {
    execFileSync(process.execPath, [esbuildBin, ...esbuildArgs], { stdio: "inherit" })
  } else {
    execFileSync(esbuildBin, esbuildArgs, { stdio: "inherit" })
  }
} catch (error) {
  fail("esbuild 构建失败：" + (error instanceof Error ? error.message : String(error)))
}
const output = readFileSync(tempPath, "utf8")

// ── 4) 产物断言（--check 与真实构建都跑；CI 只要 --check）────────────────────
const checks = [
  ["banner 起始", output.startsWith("// ==UserScript==")],
  [
    "@version " + version,
    new RegExp("^// @version\\s+" + version.replace(/\./g, "\\.") + "\\s*$", "m").test(output),
  ],
  ["IIFE 形态", /^\(\(\) => \{$/m.test(output)],
  ["无 ESM 语法残留", !/^(?:import|export)\s/m.test(output)],
  ["含 /api/plugin/claims", output.includes("/api/plugin/claims")],
  ["含 /api/plugin/tokens", output.includes("/api/plugin/tokens")],
  ["含 /api/plugin/sync-sessions", output.includes("/api/plugin/sync-sessions")],
  ["含 X-Plugin-Protocol-Version", output.includes("X-Plugin-Protocol-Version")],
  ["含 X-Plugin-Token", output.includes("X-Plugin-Token")],
  ["含 X-Plugin-Session-Token", output.includes("X-Plugin-Session-Token")],
  ["含授权页 PKCE 消息类型", output.includes("jufe-algo:plugin-pkce")],
  ["含授权页领取码消息类型", output.includes("jufe-algo:plugin-claim")],
  ["含注入的 API 基址", output.includes(apiOrigin)],
  [
    "覆盖 AtCoder 页面",
    output.includes("https://atcoder.jp/*") && output.includes("// @connect      atcoder.jp"),
  ],
  ["无 localStorage 读写", !/localStorage\s*\.\s*(?:get|set|remove)Item/.test(output)],
  ["无 document.cookie 写入", !/document\s*\.\s*cookie\s*=/.test(output)],
]
const passed = checks.filter(([, ok]) => ok).map(([label]) => label)
const failed = checks.filter(([, ok]) => !ok).map(([label]) => label)
console.log("[userscript] 源码入口   " + toDisplayPath(entry))
console.log("[userscript] 脚本版本   " + version)
console.log("[userscript] 协议版本   1")
console.log("[userscript] API 基址   " + apiOrigin)
console.log("[userscript] 产物断言   " + passed.join(" / "))
if (failed.length > 0) fail("产物断言未通过：" + failed.join("、"))

// public 产物若存在，必须仍是 IIFE + @version（W0-08 的行为 oracle 不能被写坏）
function readPublicVersion(label) {
  if (!existsSync(publicUserPath)) {
    console.warn("[userscript] 提示：public 产物不存在（" + label + "会重新生成）")
    return undefined
  }
  const source = readFileSync(publicUserPath, "utf8")
  const match = /^\/\/ @version\s+(\d+\.\d+\.\d+)\s*$/m.exec(source)
  if (!match) fail(label + "缺少 @version 元数据（行为 oracle 已损坏）")
  if (!/^\(\(\) => \{/m.test(source)) fail(label + "不是 IIFE 形态（行为 oracle 已损坏）")
  return match[1]
}

function compareVersions(left, right) {
  for (let index = 0; index < 3; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index]
  }
  return 0
}

function writeArtifact(path, content) {
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, content)
  console.log(
    "[userscript] 产物 " +
      toDisplayPath(path) +
      "（" +
      Buffer.byteLength(content, "utf8") +
      " 字节）",
  )
}

// ── 5) 收尾：--check 清理临时文件；默认写 dist；--release 过版本闸门后覆盖 public ──
if (checkOnly) {
  const currentPublicVersion = readPublicVersion("--release ")
  // 版本相同就要求 public 与当前源码构建逐字节一致，避免改了源码却把旧发布产物带上线；
  // 版本尚未 bump（源码 > public）时留给发版流程的版本闸门处理。
  if (currentPublicVersion === version) {
    const publicUser = readFileSync(publicUserPath, "utf8")
    const publicMeta = readFileSync(publicMetaPath, "utf8")
    if (publicUser !== output) {
      fail(
        "public/userscript/jufe-algo-sync.user.js 与当前源码构建不一致；请执行 node packages/userscript/build.mjs --release 重新发布。",
      )
    }
    if (publicMeta !== banner + "\n") {
      fail(
        "public/userscript/jufe-algo-sync.meta.js 与当前源码构建不一致；请执行 node packages/userscript/build.mjs --release 重新发布。",
      )
    }
  }
  cleanupTemp()
  console.log("[userscript] --check 通过：断言全过，未改动 public，未留产物。")
  process.exit(0)
}

if (release) {
  const currentPublicVersion = readPublicVersion("--release ")
  if (currentPublicVersion) {
    const currentParts = currentPublicVersion.split(".").map(Number)
    if (compareVersions(parsedVersion, currentParts) <= 0) {
      fail(
        "package.json version " +
          version +
          " 不大于 public 产物现有的 " +
          currentPublicVersion +
          "；发布前必须先 bump 版本。",
      )
    }
  }
  writeArtifact(publicUserPath, output)
  writeArtifact(publicMetaPath, banner + "\n")
  console.log("[userscript] --release 已覆盖 public 产物；日常构建用不带参数的命令。")
} else {
  writeArtifact(distPath, output)
  if (existsSync(publicUserPath)) {
    console.log("[userscript] public/userscript/ 未改动（需要发布时加 --release）。")
  }
}
cleanupTemp()
