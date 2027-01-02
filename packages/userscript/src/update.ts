// =============================================================================
// packages/userscript/src/update.ts — 脚本更新检查（meta.js @version 比对）
//
// 职责：解析 meta.js 的 @version、semver 比较、拉取并判断是否有新版本。
// 不负责：打开安装页/面板提示（index.ts / ui.ts）、构建期版本注入（build.mjs / config.ts）。
// 依赖：protocol 的 PluginFetch 类型、copy.ts 的失败文案。
// 约束：只用纯函数与注入的 fetchImpl，便于单测三个分支；请求加时间戳绕缓存；
//       meta 缺失或格式不对按失败处理，不瞎提示「已是最新」。
// =============================================================================

import { copy } from "./copy"
import type { PluginFetch } from "./protocol"

export type UpdateCheckResult =
  { kind: "latest"; version: string } | { kind: "available"; version: string; downloadUrl: string }

export interface CheckUserscriptUpdateInput {
  currentVersion: string
  metaUrl: string
  downloadUrl: string
  fetchImpl: PluginFetch
  now?: () => number
}

/** 从 meta.js 的 UserScript 头解析 @version（只接受 x.y.z）。 */
export const parseUserscriptMetaVersion = (meta: string): string | null => {
  const match = /@version\s+(\d+\.\d+\.\d+)\b/.exec(meta)
  return match?.[1] ?? null
}

/** semver 三段比较：左大于右返回正数，相等 0，小于负数。 */
export const compareVersions = (left: string, right: string): number => {
  const a = left.split(".").map(Number)
  const b = right.split(".").map(Number)
  for (let index = 0; index < 3; index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

/**
 * 拉取 meta.js 并判断是否有新版本。
 *
 * - cache:no-store + 时间戳 query，避免 CDN/浏览器缓存；
 * - meta 无法解析或请求失败时抛错，由 UI 显示「检查更新失败」；
 * - 有更新时返回下载地址，index.ts 负责 window.open（Tampermonkey 接管安装）。
 */
export const checkUserscriptUpdate = async (
  input: CheckUserscriptUpdateInput,
): Promise<UpdateCheckResult> => {
  const separator = input.metaUrl.includes("?") ? "&" : "?"
  const metaUrl = input.metaUrl + separator + "t=" + (input.now?.() ?? Date.now())
  const response = await input.fetchImpl(metaUrl, {
    cache: "no-store",
    headers: { Accept: "text/plain" },
  })
  if (!response.ok) throw new Error(copy.update.failure)
  const latest = parseUserscriptMetaVersion(await response.text())
  if (!latest) throw new Error(copy.update.failure)
  return compareVersions(latest, input.currentVersion) > 0
    ? { kind: "available", version: latest, downloadUrl: input.downloadUrl }
    : { kind: "latest", version: input.currentVersion }
}
