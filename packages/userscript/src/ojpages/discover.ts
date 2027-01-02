// =============================================================================
// packages/userscript/src/ojpages/discover.ts — 识别当前登录的 OJ 账号
//
// 职责：按平台识别当前登录账号（洛谷当前页/_uid/首页兜底；QOJ 提交页；AtCoder 用户页/首页）。
// 不负责：分页抓取、提交记录解析、token 存储。
// 依赖：各平台 parser、白名单 urls、OjPageError。
// 约束：只请求白名单 origin，不把用户输入拼进地址；登录失效/风控挑战/账号不符抛明确错误，
//       风控（CHALLENGE）不自动重试。
// =============================================================================
import type { PluginPlatform } from "../protocol"
import { OjPageError, type OjPageFetcher } from "./types"
import { assertOjOrigin } from "./urls"
import { currentPageLuoguUid, parseLuoguCurrentUid, readLuoguUidCookie } from "./luogu"
import { parseQojCurrentUsername } from "./qoj/page"
import { isAtCoderChallenge, isAtCoderLoginPage } from "./atcoder/page"
import { parseAtCoderCurrentUsername } from "./atcoder/profile"

/**
 * 发现当前登录的 OJ 账号（洛谷 UID / QOJ / AtCoder 用户名）。
 *
 * 只请求平台首页/提交页（不传用户输入）；风控挑战/未登录都抛明确错误。
 */
export async function discoverOjAccount(input: {
  platform: PluginPlatform
  origin: string
  fetchPage: OjPageFetcher
  /** 当前页面 HTML（洛谷优先从这里解析登录 UID，避免 fetch 首页拿不到登录态）。 */
  currentPageHtml?: string
  /** 当前页面 Cookie（洛谷 _uid 兜底）。 */
  cookie?: string
}): Promise<string> {
  const base = assertOjOrigin(input.platform, input.origin)
  if (input.platform === "LUOGU") {
    // 顺序与 GoAlgo 0.2.11 一致：当前页 HTML → _uid Cookie → 才 fetch 首页。
    const fromPage = currentPageLuoguUid(input.currentPageHtml)
    if (fromPage) return fromPage
    const fromCookie = readLuoguUidCookie(input.cookie ?? "")
    if (fromCookie) return fromCookie
    const response = await input.fetchPage(base + "/")
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 页面暂时无法访问，请稍后重试。")
    }
    return parseLuoguCurrentUid(response.text)
  }
  if (input.platform === "ATCODER") {
    if (input.currentPageHtml) {
      try {
        return parseAtCoderCurrentUsername(input.currentPageHtml)
      } catch (error) {
        // 当前页可能是未登录的公开题面/登录页：只有风控挑战必须立刻停止，其余再看首页登录态。
        if (error instanceof OjPageError && error.code === "CHALLENGE") throw error
      }
    }
    const homeUrl = base + "/"
    const response = await input.fetchPage(homeUrl)
    const html = response.text
    if (isAtCoderChallenge(html)) {
      throw new OjPageError(
        "CHALLENGE",
        "AtCoder 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
      )
    }
    let finalPath = ""
    try {
      finalPath = new URL(response.url || homeUrl).pathname.replace(/\/+$/, "") || "/"
    } catch {
      /* 非法 URL 按没有跳转处理，后面仍按 HTML 判定登录页 */
    }
    if (finalPath === "/login" || isAtCoderLoginPage(html)) {
      throw new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。")
    }
    if (response.status === 401 || response.status === 403) {
      throw new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。")
    }
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面暂时无法访问，请稍后重试。")
    }
    return parseAtCoderCurrentUsername(html)
  }
  const response = await input.fetchPage(base + "/submissions")
  if (response.status < 200 || response.status >= 300) {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 页面暂时无法访问，请稍后重试。")
  }
  return parseQojCurrentUsername(response.text)
}
