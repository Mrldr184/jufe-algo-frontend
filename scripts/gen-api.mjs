#!/usr/bin/env node
// =============================================================================
// scripts/gen-api.mjs — 前端 TS 类型生成（W0-03）
//
// 输入：后端 `redocly bundle` 出的 root bundle（默认 ../juxfe-algo-backend/../.tmp/gen/root.bundle.yaml，
//       可由第 1 个参数或 OPENAPI_BUNDLE 覆盖）。
// 输出：src/api/gen/types.ts（提交进仓；CI: npm run gen:api && git diff --exit-code）。
//
// 为什么读 bundle 而不是 api/openapi/root.yaml：root.yaml 用外部 $ref 引 public/private 片段，
// openapi-typescript 对多文件本地 $ref 的解析依赖 cwd 与相对基准，先 bundle 成单文件最稳（H §3-S8）。
//
// 用法：
//   npm run gen:api                    # 走默认 bundle 路径
//   node scripts/gen-api.mjs <bundle>  # 指定 bundle
// =============================================================================

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { dirname, relative, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(here, "..")

const bundlePath = resolve(
  process.argv[2] ??
    process.env.OPENAPI_BUNDLE ??
    resolve(repoRoot, "../.tmp/gen/root.bundle.yaml"),
)
const outFile = resolve(repoRoot, "src/api/gen/types.ts")

if (!existsSync(bundlePath)) {
  console.error(
    `[gen-api] 找不到 OpenAPI bundle: ${bundlePath}\n` +
      "          先在后端仓跑 make gen（或 redocly bundle api/openapi/root.yaml）。",
  )
  process.exit(1)
}

mkdirSync(dirname(outFile), { recursive: true })

console.log(`[gen-api] ${bundlePath} -> ${outFile}`)

// openapi-typescript 的可执行文件定位顺序：
//   1. 本仓 node_modules（npm ci 之后的标准位置，CI 走这条）
//   2. W0 隔离工具目录（.tmp/gen/tsgen，本机在依赖锁定之前也能跑通 make gen）
//   3. 退回 npx（可能触发联网安装，CI 上应永不走到这条）
const isWin = process.platform === "win32"

// 直接定位 openapi-typescript 的 JS 入口并用当前 node 执行。
// 不走 .bin/openapi-typescript.cmd：cmd 包裹层（shell:true）会对含中文的绝对路径做
// 百分号转义（%E7%A8%8B...），导致 openapi-typescript 报 ENOENT（实测 2026-12-08）。
const pkgEntry = (root) => resolve(root, "node_modules/openapi-typescript/bin/cli.js")
const localEntry = pkgEntry(repoRoot)
const isolatedEntry = pkgEntry(resolve(repoRoot, "../.tmp/gen/tsgen"))

let cmd = process.execPath // 当前 node
let args
if (existsSync(localEntry)) {
  args = [localEntry, bundlePath, "-o", outFile]
} else if (existsSync(isolatedEntry)) {
  console.log("[gen-api] 使用 W0 隔离工具目录中的 openapi-typescript")
  args = [isolatedEntry, bundlePath, "-o", outFile]
} else {
  const npxBin = isWin ? "npx.cmd" : "npx"
  cmd = npxBin
  args = ["--no-install", "openapi-typescript", bundlePath, "-o", outFile]
}

// 🔴 Windows + 非 ASCII 绝对路径：openapi-typescript 内部把路径转 file URL，中文会被百分号
// 转义（%E7%A8%8B...）后 ENOENT（实测 2026-12-08）。传**相对路径**（相对 cwd）即可绕开——
// 相对段 alway ASCII。
const relArg = (abs) => relative(repoRoot, abs)
const finalArgs = args.map((a) => (a === bundlePath || a === outFile ? relArg(a) : a))

try {
  execFileSync(cmd, finalArgs, {
    cwd: repoRoot,
    stdio: "inherit",
    shell: cmd !== process.execPath && isWin,
  })
} catch {
  console.error(
    "[gen-api] openapi-typescript 执行失败。请先在仓内安装（package.json devDependencies）：\n" +
      "           npm install --save-dev --save-exact openapi-typescript@7.13.0\n" +
      `           实际命令: ${cmd} ${finalArgs.join(" ")}`,
  )
  process.exit(2)
}

// 生成物必须 prettier-clean：否则 CI 的 format:check 会红（W0-16 前端门禁）。
// 不能靠手工格式化——下次 gen:api 又会脏，所以格式化属于生成链的一步。
// 用仓库既有 prettier 配置（resolveConfig 读取 .prettierrc / package.json），
// 不改配置、不 ignore 该文件。
const prettierFormatted = await formatWithPrettier(outFile)
if (!prettierFormatted) {
  console.error(
    "[gen-api] 警告：未找到 prettier，生成物可能不满足 format:check。" +
      "请先 npm ci（prettier 是 devDependency）。",
  )
  process.exit(3)
}

console.log("[gen-api] done")

// formatWithPrettier formats file in place with the repo prettier config.
// Returns false when prettier is unavailable (caller decides whether that is fatal).
async function formatWithPrettier(file) {
  const requireFromHere = createRequire(import.meta.url)
  let prettier
  try {
    prettier = requireFromHere("prettier")
  } catch {
    return false
  }
  const config = (await prettier.resolveConfig(file)) ?? {}
  const formatted = await prettier.format(readFileSync(file, "utf8"), {
    ...config,
    filepath: file,
  })
  writeFileSync(file, formatted)
  return true
}
