// =============================================================================
// packages/userscript/src/ojpages/qoj/page.ts — QOJ 页面级判定与值转换
//
// 职责：QOJ 风控挑战/登录页判定、用户名解码、判题文本 → verdict、时间 → UTC ISO、分页判定。
// 不负责：整页记录解析（record.ts）、单元格/字段提取（cells.ts / fields.ts）、网络。
// 依赖：protocol 的判题类型、html 工具、OjPageError。
// 约束：遵循 QOJ UTC+8 时间口径；无法识别的判题保守记 UNKNOWN；风控/登录抛明确错误。
// =============================================================================
import type { PluginVerdict } from "../../protocol"
import { decodeHtmlEntities, htmlRawText, safeDecodeUriComponent } from "../html"
import { OjPageError } from "../types"

/** QOJ 人机验证 / Cloudflare 挑战页判定（命中后不自动重试）。 */
export function isQojChallenge(html: string): boolean {
  return /Just a moment|cf-chl-|challenge-platform|cf-browser-verification|Attention Required/i.test(
    html,
  )
}
export function decodeQojLinkUsername(raw: string): string {
  return safeDecodeUriComponent(decodeHtmlEntities(raw)).trim()
}

export function decodeQojDisplayUsername(raw: string): string {
  return htmlRawText(raw)
}
export const QOJ_USERNAME_ELEMENT_PATTERN =
  /<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bclass=["'][^"']*\buoj-username\b[^"']*["'][^>]*>([\s\S]*?)<\/\1\s*>/i

export function qojUsernameElementText(html: string): string | undefined {
  const inner = QOJ_USERNAME_ELEMENT_PATTERN.exec(html)?.[2]
  if (inner === undefined) return undefined
  const name = decodeQojDisplayUsername(inner)
  return name || undefined
}

export interface QojProfileLink {
  index: number
  username: string
}

export function qojProfileLinks(html: string): QojProfileLink[] {
  const links: QojProfileLink[] = []
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1]
    if (!hrefRaw) continue
    const href = decodeHtmlEntities(hrefRaw)
    const raw = /\/user\/profile\/([^"'/?#<>\s]+)/i.exec(href)?.[1]
    if (!raw) continue
    const username = decodeQojLinkUsername(raw)
    if (!username) continue
    links.push({ index: match.index ?? 0, username })
  }
  return links
}

/** 导航/下拉/设置菜单里的 profile 链接才当作当前登录用户，避免把正文里的他人链接认成自己。 */
export function qojProfileLinkInNav(html: string, index: number): boolean {
  const before = html.slice(Math.max(0, index - 4000), index).toLowerCase()
  const lastNavOpen = Math.max(before.lastIndexOf("<nav"), before.lastIndexOf("<header"))
  const lastNavClose = Math.max(before.lastIndexOf("</nav>"), before.lastIndexOf("</header"))
  if (lastNavOpen > lastNavClose) return true
  const tail = lastNavClose >= 0 ? before.slice(lastNavClose) : before
  return /\b(?:class|id)\s*=\s*["'][^"']*(?:navbar|nav-item|nav-link|dropdown|navigation|uoj-navbar|menu)[^"']*["']/i.test(
    tail,
  )
}

/** 从 QOJ 页面读当前登录用户名（未登录抛 LOGIN_REQUIRED；挑战页抛 CHALLENGE）。 */
export function parseQojCurrentUsername(html: string): string {
  if (isQojChallenge(html)) {
    throw new OjPageError(
      "CHALLENGE",
      "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
    )
  }
  const logoutAt = html.search(/href\s*=\s*["'][^"']*\/logout(?:[?"'])/i)
  if (logoutAt < 0) throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。")
  const prefix = html.slice(0, logoutAt)
  const profiles = qojProfileLinks(prefix)
  const navProfile = profiles.filter((link) => qojProfileLinkInNav(prefix, link.index)).at(-1)
  if (navProfile) return navProfile.username
  const spanName = qojUsernameElementText(prefix)
  if (spanName) return spanName
  const fallback = profiles.at(-1)
  if (fallback) return fallback.username
  throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。")
}

/** QOJ 展示时间按 Asia/Shanghai（UTC+8）解析；带显式时区的 ISO 按其时区；非法返回 undefined。 */
export function qojTimeToIso(value: string): string | undefined {
  const text = decodeHtmlEntities(value)
    .replace(/\u00a0/g, " ")
    .trim()
  if (!text) return undefined
  const validParts = (
    year: number,
    month: number,
    day: number,
    hour: number,
    minute: number,
    second: number,
  ): boolean => {
    if (year < 1000 || year > 9999) return false
    if (month < 1 || month > 12 || hour < 0 || hour > 23) return false
    if (minute < 0 || minute > 59 || second < 0 || second > 59) return false
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return day >= 1 && day <= daysInMonth
  }
  const zoned =
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})$/i.exec(
      text,
    )
  if (zoned) {
    const [year, month, day, hour, minute, second] = zoned
      .slice(1, 7)
      .map((part) => Number(part ?? 0))
    if (!validParts(year!, month!, day!, hour!, minute!, second ?? 0)) return undefined
    const normalized = text
      .replace(" ", "T")
      .replace(/z$/i, "Z")
      .replace(/([+-]\d{2})(\d{2})$/, "$1:$2")
    const milliseconds = Date.parse(normalized)
    return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : undefined
  }
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(text)
  if (!local) return undefined
  const [, year, month, day, hour, minute, second] = local.map((part) => Number(part))
  if (!validParts(year!, month!, day!, hour!, minute!, second!)) return undefined
  const milliseconds = Date.UTC(year!, month! - 1, day!, hour! - 8, minute!, second!)
  return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : undefined
}

/** QOJ 判题文本 → 统一枚举；尾部通过标记（✓/✔/✅）不改变语义，未知文本归 UNKNOWN。 */
export function qojVerdictFromText(value: string): PluginVerdict {
  let text = decodeHtmlEntities(value)
    .replace(/\u00a0/g, " ")
    .trim()
  let acceptedMark = false
  const stripped = text.replace(/[✓✔✅]+\s*$/, "")
  if (stripped !== text) {
    acceptedMark = true
    text = stripped.trim()
  }
  const lower = text.toLowerCase()
  if (!lower) return "UNKNOWN"
  if (acceptedMark && /^100(?:\.0+)?$/.test(lower)) return "AC"
  if (lower === "accepted" || lower === "ac") return "AC"
  if (lower.startsWith("wrong answer") || lower.startsWith("wrong")) return "WRONG_ANSWER"
  if (lower.startsWith("time limit")) return "TIME_LIMIT_EXCEEDED"
  if (lower.startsWith("memory limit")) return "MEMORY_LIMIT_EXCEEDED"
  if (lower.startsWith("runtime error")) return "RUNTIME_ERROR"
  if (lower.startsWith("compil")) return "COMPILE_ERROR"
  if (lower.startsWith("output limit")) return "OUTPUT_LIMIT_EXCEEDED"
  if (lower.startsWith("presentation")) return "PRESENTATION_ERROR"
  if (lower.startsWith("unaccepted") || lower.startsWith("fail")) return "WRONG_ANSWER"
  return "UNKNOWN"
}
