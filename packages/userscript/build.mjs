#!/usr/bin/env node
// =============================================================================
// packages/userscript/build.mjs — userscript IIFE 构建骨架（W1-F01）
//
// 背景（W0-08 源码考古结论）：仓库里只有 public/userscript/*.user.js 的构建产物
// （101KB、@version 0.1.5），源码从未入 git 历史（0 个 packages/ 对象）。
// 本任务只搭「构建骨架」：esbuild → IIFE + @version banner → 输出到 public/userscript/。
// 真正的业务源码由 W3d-08 以现有 bundle 为行为 oracle 重写，本骨架届时直接复用。
//
// 用法：node packages/userscript/build.mjs [--check]
//   --check  只校验配置与产物存在性，不重写 public/userscript/（CI 安全模式）
// =============================================================================
import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "../..")
const entry = resolve(here, "src/index.ts")
const bundlePath = resolve(repoRoot, "public/userscript/jufe-algo-sync.user.js")
const outfile = bundlePath
const checkOnly = process.argv.includes("--check")

const fail = (message) => {
  console.error("[userscript] ERROR: " + message)
  process.exit(1)
}

// 1) 现状断言：产物必须存在且带 IIFE + @version（W3d-08 的 oracle 不能被误删）
if (!existsSync(bundlePath))
  fail("public/userscript/jufe-algo-sync.user.js 缺失（W0-08 要求保留 bundle）")
const bundleSource = readFileSync(bundlePath, "utf8")
if (!/^\/\/ @version\s+\d+\.\d+\.\d+/m.test(bundleSource)) fail("bundle 缺 @version 元数据")
if (!/^\(\(\) => \{/m.test(bundleSource)) fail("bundle 不是 IIFE 形态")

// 2) 源码是否已就位（W3d-08 之前必然缺失）
if (!existsSync(entry)) {
  console.log(
    "[userscript] 源码未就位（packages/userscript/src/index.ts 不存在）——符合 W0-08 考古结论。",
  )
  console.log("[userscript] 构建骨架已就绪；W3d-08 补齐源码后本脚本即可产出 IIFE。")
  console.log("[userscript] oracle bundle: " + bundlePath + "（@version 见文件头）")
  process.exit(0)
}

if (checkOnly) {
  console.log("[userscript] --check：源码与 oracle 均存在，跳过重写。")
  process.exit(0)
}

// 3) 真实构建（W3d-08 启用）：esbuild → IIFE + banner
const esbuild = resolve(repoRoot, "node_modules/esbuild/bin/esbuild")
const meta = JSON.parse(readFileSync(resolve(here, "package.json"), "utf8"))
execFileSync(
  process.execPath,
  [
    esbuild,
    entry,
    "--bundle",
    "--format=iife",
    "--target=es2020",
    "--outfile=" + outfile,
    "--banner:js=// ==UserScript==" +
      String.fromCharCode(10) +
      "// @version " +
      meta.version +
      String.fromCharCode(10) +
      "// ==/UserScript==",
  ],
  { stdio: "inherit" },
)
console.log("[userscript] built -> " + outfile)
