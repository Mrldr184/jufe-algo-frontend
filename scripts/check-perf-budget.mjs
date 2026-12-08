#!/usr/bin/env node
/**
 * scripts/check-perf-budget.mjs — 前端首屏性能预算门禁（W6-04，无新增依赖）
 *
 * 用法：node scripts/check-perf-budget.mjs
 * 前置：npm run build-only（读 dist/ 产物；dist 缺失直接判失败）
 *
 * 门禁（阈值依据实测基线，理由见 .tmp/w6/PERF.md）：
 *  1. 入口 JS gzip ≤ 128 KiB（实测 90.8 KiB，留 ~41% 余量）
 *  2. 每个路由页面 chunk gzip ≤ 24 KiB（实测最大 5.6 KiB）
 *  3. 任一异步 chunk gzip ≤ 32 KiB（实测最大 9.3 KiB，防 vendor 倾倒）
 *  4. 入口不得含 ECharts/zrender、marked、DOMPurify（按内容标记）
 *  5. 所有路由必须 component: () => import(...)，且每个路由有独立 chunk、
 *     该 chunk 被入口以 import("./xxx.js") 动态引用
 *
 * 退出码：0 = 达标；1 = 不达标 / dist 缺失。
 */

import { existsSync, readFileSync, readdirSync, statSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { gzipSync } from "node:zlib"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "..")
const distDir = resolve(repoRoot, "dist")
const assetsDir = join(distDir, "assets")
const routerFile = resolve(repoRoot, "src/app/router/index.ts")
const mainFile = resolve(repoRoot, "src/main.ts")

const KIB = 1024
const BUDGET = {
  entryGzip: 128 * KIB,
  routeChunkGzip: 24 * KIB,
  asyncChunkGzip: 32 * KIB,
}

/** 首屏（入口）允许/禁止出现的第三方库内容标记（大小写不敏感） */
const ENTRY_LIBS = [
  {
    name: "ECharts/zrender",
    markers: ["echarts", "zrender"],
    gated: true,
    hint: "图表库必须留在路由级异步 chunk，并经 echarts/core 按需注册",
  },
  {
    name: "marked",
    markers: ["marked"],
    gated: true,
    hint: "Markdown 渲染应由内容页按需加载，不进首屏",
  },
  {
    name: "DOMPurify",
    markers: ["dompurify"],
    gated: true,
    hint: "HTML 清洗应由内容页按需加载，不进首屏",
  },
  {
    name: "FontAwesome",
    markers: ["fontawesome"],
    gated: false,
  },
]

const failures = []
const warnings = []
const fail = (message) => failures.push(message)
const warn = (message) => warnings.push(message)
const bytes = (n) => n.toLocaleString("en-US") + " B (" + (n / KIB).toFixed(1) + " KiB)"
const ratio = (used, budget) => Math.round((used / budget) * 100) + "%"
const gzipSize = (buffer) => gzipSync(buffer, { level: 9 }).length

const section = (title) => {
  console.log("")
  console.log("=== " + title + " ===")
}

// ---------------------------------------------------------------------------
// 0. 产物与源码前置
// ---------------------------------------------------------------------------
if (!existsSync(distDir) || !existsSync(assetsDir)) {
  console.error("[perf-budget] 缺少 dist/。请先运行 npm run build-only（Node 22）。")
  process.exit(1)
}
if (!existsSync(routerFile)) {
  console.error("[perf-budget] 找不到路由源码: " + routerFile)
  process.exit(1)
}

const assetNames = readdirSync(assetsDir)
const jsAssets = assetNames.filter((name) => name.endsWith(".js")).sort()
const cssAssets = assetNames.filter((name) => name.endsWith(".css")).sort()
const jsBytes = new Map()
const jsText = new Map()
for (const name of jsAssets) {
  const buffer = readFileSync(join(assetsDir, name))
  jsBytes.set(name, { raw: buffer.length, gzip: gzipSize(buffer) })
  jsText.set(name, buffer.toString("utf8"))
}
const cssBytes = cssAssets
  .map((name) => {
    const buffer = readFileSync(join(assetsDir, name))
    return { name, raw: buffer.length, gzip: gzipSize(buffer) }
  })
  .sort((a, b) => b.gzip - a.gzip)

const html = readFileSync(join(distDir, "index.html"), "utf8")
const entryMatch = /<script[^>]*\btype="module"[^>]*\bsrc="([^"]+)"/i.exec(html)
if (!entryMatch) {
  console.error("[perf-budget] dist/index.html 里找不到 type=module 的入口 script。")
  process.exit(1)
}
const entryName = basename(entryMatch[1])
if (!jsBytes.has(entryName)) {
  console.error("[perf-budget] 入口 chunk 不存在: " + entryName)
  process.exit(1)
}
const entry = jsBytes.get(entryName)
const entryText = jsText.get(entryName) ?? ""
const entryLower = entryText.toLowerCase()

const entryCssName = (() => {
  const match = /<link[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"/i.exec(html)
  return match ? basename(match[1]) : null
})()

// ---------------------------------------------------------------------------
// 1. 路由懒加载静态检查 + 路由 chunk 定位
// ---------------------------------------------------------------------------
section("路由懒加载（静态检查 src/app/router/index.ts）")

const routerSrc = readFileSync(routerFile, "utf8")
const dynamicRouteRe = /component:\s*\(\)\s*=>\s*import\(\s*["']([^"']+)["']\s*\)/g
const dynamicSpecs = [...routerSrc.matchAll(dynamicRouteRe)].map((match) => match[1])
const componentCount = (routerSrc.match(/\bcomponent\s*:/g) ?? []).length
console.log("component 声明: " + componentCount + "，动态 import: " + dynamicSpecs.length)
if (componentCount === 0) {
  fail("[lazy] 路由源码里没有解析到任何 component 声明，检查脚本正则或路由结构。")
} else if (componentCount !== dynamicSpecs.length) {
  fail(
    "[lazy] 有 " +
      (componentCount - dynamicSpecs.length) +
      " 个路由不是 component: () => import(...)；路由必须懒加载。",
  )
}

const isHashChunk = (suffix) => /^[A-Za-z0-9_-]{8}\.js$/.test(suffix)
const routeChunks = []
for (const spec of dynamicSpecs) {
  const rel = spec.replace(/^@\//, "src/")
  const abs = resolve(repoRoot, rel)
  const base = basename(rel).replace(/\.vue$/, "")
  if (!existsSync(abs)) {
    fail("[lazy] 路由指向的文件不存在: " + rel)
    continue
  }
  const matches = jsAssets.filter((name) => {
    if (name === base + ".js") return true
    if (!name.startsWith(base + "-")) return false
    return isHashChunk(name.slice(base.length + 1))
  })
  if (matches.length !== 1) {
    fail(
      "[lazy] 路由 " +
        rel +
        " 未产出唯一独立 chunk（匹配 " +
        matches.length +
        " 个: " +
        (matches.join(", ") || "无") +
        "）",
    )
    continue
  }
  const chunk = matches[0]
  if (chunk === entryName) {
    fail("[lazy] 路由 " + rel + " 被打进入口 chunk（" + chunk + "）")
    continue
  }
  if (!entryText.includes("./" + chunk)) {
    fail("[lazy] 入口没有动态引用路由 chunk: " + chunk + "（" + rel + "）")
  }
  routeChunks.push({ spec, rel, chunk })
}

// 路由首屏闭包 = 页面 chunk + 其静态 import 的共享 chunk（不含入口，入口单独计）
const staticDeps = (name) => {
  const text = jsText.get(name) ?? ""
  return [...text.matchAll(/\bfrom\s*["']\.\/([^"']+\.js)["']/g)].map((match) => match[1])
}
const closureOf = (start) => {
  const seen = new Set()
  const stack = [start]
  while (stack.length > 0) {
    const current = stack.pop()
    if (!current || seen.has(current) || !jsBytes.has(current)) continue
    seen.add(current)
    for (const dep of staticDeps(current)) stack.push(dep)
  }
  return [...seen]
}
const sumGzip = (names) => names.reduce((total, name) => total + (jsBytes.get(name)?.gzip ?? 0), 0)

// ---------------------------------------------------------------------------
// 2. 入口预算 + 首屏库内容标记
// ---------------------------------------------------------------------------
section("入口 chunk")
console.log(
  "入口 JS: " +
    entryName +
    "  raw " +
    bytes(entry.raw) +
    "  gzip " +
    bytes(entry.gzip) +
    " / 预算 " +
    bytes(BUDGET.entryGzip) +
    "（" +
    ratio(entry.gzip, BUDGET.entryGzip) +
    "）",
)
if (entry.gzip > BUDGET.entryGzip) {
  fail(
    "[budget] 入口 JS gzip " +
      bytes(entry.gzip) +
      " 超出预算 " +
      bytes(BUDGET.entryGzip) +
      "（超 " +
      bytes(entry.gzip - BUDGET.entryGzip) +
      "）",
  )
}
if (entryCssName) {
  const cssBuffer = readFileSync(join(assetsDir, entryCssName))
  console.log(
    "入口 CSS: " +
      entryCssName +
      "  raw " +
      bytes(cssBuffer.length) +
      "  gzip " +
      bytes(gzipSize(cssBuffer)),
  )
}

const detectedLibs = []
for (const lib of ENTRY_LIBS) {
  const hit = lib.markers.some((marker) => entryLower.includes(marker))
  if (hit) detectedLibs.push(lib.name + (lib.gated ? "(禁止)" : "(预期)"))
  if (hit && lib.gated) {
    fail("[entry] 首屏入口包含 " + lib.name + "；" + (lib.hint ?? "应由路由按需加载"))
  }
}
console.log("首屏第三方库标记: " + (detectedLibs.join(", ") || "无"))

// ---------------------------------------------------------------------------
// 3. 路由 chunk / 异步 chunk 体积
// ---------------------------------------------------------------------------
section("路由 chunk（页面 + 静态依赖，不含入口）")
const routeRows = routeChunks.map((route) => {
  const own = jsBytes.get(route.chunk)
  const closure = closureOf(route.chunk).filter((name) => name !== entryName)
  return { ...route, raw: own?.raw ?? 0, gzip: own?.gzip ?? 0, closureGzip: sumGzip(closure) }
})
const pad = (value, width) => String(value).padEnd(width)
const columns = (values, widths) =>
  values.map((value, index) => pad(value, widths[index])).join("  ")
console.log(columns(["路由组件", "chunk", "raw", "gzip", "静态闭包 gzip"], [46, 34, 22, 22, 22]))
for (const row of routeRows) {
  console.log(
    columns(
      [row.rel, row.chunk, bytes(row.raw), bytes(row.gzip), bytes(row.closureGzip)],
      [46, 34, 22, 22, 22],
    ),
  )
  if (row.gzip > BUDGET.routeChunkGzip) {
    fail(
      "[route] " +
        row.chunk +
        " gzip " +
        bytes(row.gzip) +
        " 超过单路由预算 " +
        bytes(BUDGET.routeChunkGzip),
    )
  }
}

section("异步 chunk（全部，按体积降序）")
const asyncRows = jsAssets
  .filter((name) => name !== entryName)
  .map((name) => ({ name, ...jsBytes.get(name) }))
  .sort((a, b) => b.gzip - a.gzip)
for (const row of asyncRows.slice(0, 10)) {
  console.log(columns([row.name, "raw " + bytes(row.raw), "gzip " + bytes(row.gzip)], [38, 26, 26]))
}
for (const row of asyncRows) {
  if (row.gzip > BUDGET.asyncChunkGzip) {
    fail(
      "[async] " +
        row.name +
        " gzip " +
        bytes(row.gzip) +
        " 超过异步 chunk 预算 " +
        bytes(BUDGET.asyncChunkGzip),
    )
  }
}
const totalAsyncGzip = asyncRows.reduce((total, row) => total + row.gzip, 0)
console.log(
  "异步 chunk " +
    asyncRows.length +
    " 个，合计 gzip " +
    bytes(totalAsyncGzip) +
    "；路由页面 " +
    routeRows.length +
    " 个",
)
const asyncCss = cssBytes.filter((row) => row.name !== entryCssName)
const totalCssGzip = cssBytes.reduce((total, row) => total + row.gzip, 0)
console.log(
  "CSS " +
    cssBytes.length +
    " 个，合计 gzip " +
    bytes(totalCssGzip) +
    "；最大异步 CSS " +
    (asyncCss[0] ? asyncCss[0].name + " " + bytes(asyncCss[0].gzip) : "无"),
)

// ---------------------------------------------------------------------------
// 4. dist 新鲜度 + 汇总
// ---------------------------------------------------------------------------
const sourceFiles = [routerFile, mainFile].filter((file) => existsSync(file))
if (sourceFiles.length > 0) {
  const newestSource = Math.max(...sourceFiles.map((file) => statSync(file).mtimeMs))
  const entryMtime = statSync(join(assetsDir, entryName)).mtimeMs
  if (entryMtime + 1000 < newestSource) {
    warn("[stale] dist 入口比 router/main 旧，数字可能过期；建议先 npm run build-only。")
  }
}

section("检查项")
const checkLines = []
if (
  routeRows.length === dynamicSpecs.length &&
  failures.every((item) => !item.startsWith("[lazy]"))
) {
  checkLines.push(
    "[PASS] 路由全部懒加载（" + routeRows.length + "/" + dynamicSpecs.length + "），各自独立 chunk",
  )
} else {
  checkLines.push("[FAIL] 路由懒加载/chunk 检查未通过（见上方明细）")
}
checkLines.push(
  (entry.gzip <= BUDGET.entryGzip ? "[PASS]" : "[FAIL]") +
    " 入口 JS gzip " +
    bytes(entry.gzip) +
    " ≤ " +
    bytes(BUDGET.entryGzip),
)
checkLines.push(
  (detectedLibs.length === 0 || !detectedLibs.some((name) => name.includes("(禁止)"))
    ? "[PASS]"
    : "[FAIL]") + " 入口不含 ECharts/marked/DOMPurify",
)
const oversizedAsync = asyncRows.filter((row) => row.gzip > BUDGET.asyncChunkGzip)
checkLines.push(
  (oversizedAsync.length === 0 ? "[PASS]" : "[FAIL]") +
    " 异步 chunk ≤ " +
    bytes(BUDGET.asyncChunkGzip) +
    "（实测最大 " +
    bytes(asyncRows[0]?.gzip ?? 0) +
    "）",
)
const oversizedRoutes = routeRows.filter((row) => row.gzip > BUDGET.routeChunkGzip)
checkLines.push(
  (oversizedRoutes.length === 0 ? "[PASS]" : "[FAIL]") +
    " 单路由 chunk ≤ " +
    bytes(BUDGET.routeChunkGzip),
)
for (const line of checkLines) console.log("  " + line)
for (const message of warnings) console.log("  [WARN] " + message)

if (failures.length > 0) {
  console.error("")
  console.error("性能预算未通过（" + failures.length + " 项）：")
  for (const message of failures) console.error("  - " + message)
  process.exit(1)
}

console.log("")
console.log(
  "性能预算通过：入口 " +
    bytes(entry.gzip) +
    "，路由 " +
    routeRows.length +
    " 个，异步 " +
    asyncRows.length +
    " 个。",
)
