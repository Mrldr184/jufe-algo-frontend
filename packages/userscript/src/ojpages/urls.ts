// =============================================================================
// packages/userscript/src/ojpages/urls.ts — 平台 origin 白名单与记录页 URL 固定模板
//
// 职责：校验平台 origin 属于共享协议白名单；按平台/账号/页码拼记录页地址。
// 不负责：发请求、解析页面或判断登录态。
// 依赖：共享协议 PLUGIN_SITE_ORIGINS、protocol 的平台类型、OjPageError。
// 约束：只接受白名单 https origin；URL 用固定模板构造，不跟随用户输入访问任意地址。
// =============================================================================
import { PLUGIN_SITE_ORIGINS } from "../../../oj-protocol/src"
import type { PluginPlatform } from "../protocol"
import { OjPageError } from "./types"

/** 校验 origin 属于该平台白名单（防止拼出任意 URL）。 */
export function assertOjOrigin(platform: PluginPlatform, origin: string): string {
  let parsed: URL
  try {
    parsed = new URL(origin)
  } catch {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 站点地址不合法，已停止同步。")
  }
  if (!PLUGIN_SITE_ORIGINS[platform].includes(parsed.origin)) {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 站点不在允许抓取的范围内，已停止同步。")
  }
  return parsed.origin
}

/** 构建记录页 URL（固定模板；参数只来自已校验的账号与页码）。 */
export function buildOjRecordUrl(
  platform: PluginPlatform,
  origin: string,
  account: string,
  page: number,
): string {
  const base = assertOjOrigin(platform, origin)
  if (platform === "LUOGU") {
    return base + "/record/list?user=" + encodeURIComponent(account) + "&page=" + String(page)
  }
  if (platform === "ATCODER") {
    return base + "/users/" + encodeURIComponent(account) + "/history"
  }
  return base + "/submissions?page=" + String(page) + "&submitter=" + encodeURIComponent(account)
}
