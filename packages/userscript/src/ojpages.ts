// =============================================================================
// packages/userscript/src/ojpages.ts — 洛谷 / QOJ / AtCoder 提交页面抓取（行为对照 public 旧脚本 oracle）
//
// 只做两件事：
//   1. 从当前登录页解析「当前 OJ 账号」（洛谷数字 UID / QOJ / AtCoder 用户名）；
//   2. 按页读取提交列表并归一成 PluginSyncRecord（protocol.ts），按需逐页抓取
//      （不做「先扫完全部页再上报」的预扫；下一页由 sync.ts 在等待/上报期间预取）。
//
// 红线：
//   · 只请求白名单 origin（www.luogu.com.cn / luogu.com.cn / qoj.ac），URL 固定模板，不 fetch 用户输入；
//   · 不解析/上传代码内容，只取提交号、题号、题名、判题结果、语言、时间；
//   · 触发风控/人机验证时抛 CHALLENGE，由 UI 提示用户先手动验证，**绝不自动重试**（《数据从哪里来》）。
// =============================================================================

import {
  PLUGIN_PER_PAGE_LIMITS,
  type PluginPlatform,
  type PluginSyncRecord,
  type PluginVerdict,
} from "./protocol"
import { luoguLanguageName } from "./luoguLanguages"
import type { PluginPageSlice, PluginPageSource } from "./sync"

/** 抓取一页 HTML 的最小响应（便于单测/模拟注入）。 */
export interface OjPageResponse {
  url: string
  status: number
  text: string
}

export type OjPageFetcher = (url: string) => Promise<OjPageResponse>

export type OjPageErrorCode =
  | "LOGIN_REQUIRED"
  | "CHALLENGE"
  | "LAYOUT_CHANGED"
  | "ACCOUNT_MISMATCH"
  | "PAGE_UNAVAILABLE"
  | "PAGE_LIMIT"

/** OJ 页面异常：message 一律中文可直接展示。 */
export class OjPageError extends Error {
  readonly code: OjPageErrorCode

  constructor(code: OjPageErrorCode, message: string) {
    super(message)
    this.name = "OjPageError"
    this.code = code
  }
}

/** 允许抓取的 OJ origin（精确匹配，不做通配）。 */
export const OJ_ORIGINS: Readonly<Record<PluginPlatform, readonly string[]>> = {
  LUOGU: ["https://www.luogu.com.cn", "https://luogu.com.cn"],
  QOJ: ["https://qoj.ac"],
  ATCODER: ["https://atcoder.jp"],
}

/** 单平台页数上限（《数据从哪里来》：洛谷 500、QOJ 200、AtCoder 逻辑页 2000）。 */
export const OJ_MAX_PAGES: Readonly<Record<PluginPlatform, number>> = {
  LUOGU: 500,
  QOJ: 200,
  ATCODER: 2000,
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined
}

function positiveInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined
}

function nonNegativeInteger(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : undefined
}

function numericUid(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value)
  if (typeof value === "string" && /^[1-9][0-9]*$/.test(value)) return value
  return undefined
}

/** 洛谷提交状态 → 统一判题结果（口径沿用旧 v1 后端 normalizeLuoGuStatus）。 */
export function luoguStatusToVerdict(status: number): PluginVerdict {
  switch (status) {
    case 12:
      return "AC"
    case 2:
      return "COMPILE_ERROR"
    case 3:
      return "OUTPUT_LIMIT_EXCEEDED"
    case 4:
      return "MEMORY_LIMIT_EXCEEDED"
    case 5:
      return "TIME_LIMIT_EXCEEDED"
    case 6:
    case 11:
    case 14:
      return "WRONG_ANSWER"
    case 7:
      return "RUNTIME_ERROR"
    default:
      return "UNKNOWN"
  }
}

/**
 * 解析洛谷页面内嵌上下文（lentille / _feInjection），返回 JSON 对象。
 * 结构变化时抛 LAYOUT_CHANGED（不猜 HTML）。
 */
export function extractLuoguContext(html: string): Record<string, unknown> {
  if (/<title[^>]*>[^<]*(?:登录|login)[^<]*<\/title>/i.test(html)) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。")
  }
  const injected =
    /window\._feInjection\s*=\s*JSON\.parse\(decodeURIComponent\("((?:\\.|[^"\\])*)"\)\)/s.exec(
      html,
    )?.[1]
  if (injected) {
    try {
      const context = asRecord(JSON.parse(decodeURIComponent(injected)))
      if (context) return context
    } catch {
      /* 落到下面的统一错误 */
    }
    throw new OjPageError("LAYOUT_CHANGED", "洛谷页面结构发生变化，插件无法解析；请升级插件版本。")
  }
  const lentille = /<script\b[^>]*\bid=["']lentille-context["'][^>]*>([\s\S]*?)<\/script\s*>/i.exec(
    html,
  )?.[1]
  if (lentille) {
    try {
      const parsed = asRecord(JSON.parse(lentille.trim()))
      if (parsed) {
        const nested = asRecord(parsed.data)
        return nested ? { ...parsed, data: nested } : parsed
      }
    } catch {
      /* 落到下面的统一错误 */
    }
  }
  throw new OjPageError("LAYOUT_CHANGED", "洛谷页面结构发生变化，插件无法解析；请升级插件版本。")
}

/** 从洛谷上下文读当前登录 UID（未登录抛 LOGIN_REQUIRED）。 */
export function parseLuoguCurrentUid(html: string): string {
  const context = extractLuoguContext(html)
  const data = asRecord(context.data)
  const direct =
    asRecord(context.currentUser) ??
    asRecord(context.user) ??
    asRecord(data?.currentUser) ??
    asRecord(data?.user)
  const uid = numericUid(direct?.uid)
  if (!uid) throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。")
  return uid
}

/**
 * 从 Cookie 读洛谷 UID（`_uid=` 必须是正整数）；没有/非法返回 undefined。
 * 当前页 HTML 解析失败时兜底（与 GoAlgo 0.2.11 的 readLuoguUidCookie 同口径）。
 */
export function readLuoguUidCookie(cookie: string): string | undefined {
  const value = cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith("_uid="))
    ?.slice(5)
  return value && /^[1-9][0-9]*$/.test(value) ? value : undefined
}

/** 当前页 HTML 能解析出 UID 就用；解析失败（未登录/结构变化）交给 cookie/首页兜底。 */
function currentPageLuoguUid(html: string | undefined): string | undefined {
  if (!html) return undefined
  try {
    return parseLuoguCurrentUid(html)
  } catch {
    return undefined
  }
}

/** 记录页解析结果（remoteCount/perPage 用于 start 与进度）。 */
export interface OjRecordPage {
  remoteCount: number
  perPage: number
  records: PluginSyncRecord[]
  hasNext: boolean
  checkpoint?: string
}

/** 洛谷上下文显式「需要登录」标记（GoAlgo isLoginContext 同款）。 */
function isLuoguLoginContext(context: Record<string, unknown>): boolean {
  const data = asRecord(context.data)
  const error = asRecord(data?.error)
  const errorData = asRecord(data?.errorData) ?? asRecord(error?.errorData)
  return (
    data?.needLogin === 1 ||
    error?.needLogin === 1 ||
    errorData?.needLogin === 1 ||
    error?.errorType === "LuoguWeb\\Spilopelia\\Exception\\UserUnloginException"
  )
}

/** 解析洛谷 /record/list 页面（失败一律 LAYOUT_CHANGED，不做静默丢弃）。 */
export function parseLuoguRecordPage(
  html: string,
  options: { expectedUid: string; page: number },
): OjRecordPage {
  const context = extractLuoguContext(html)
  if (isLuoguLoginContext(context)) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在洛谷登录后再同步。")
  }
  const data = asRecord(context.data)
  const currentData = asRecord(context.currentData)
  const container = asRecord(currentData?.records) ?? asRecord(data?.records)
  const rawRecords = container?.result
  const perPage = positiveInteger(container?.perPage)
  const remoteCount = nonNegativeInteger(container?.count)
  if (!Array.isArray(rawRecords) || perPage === undefined || remoteCount === undefined) {
    throw new OjPageError(
      "LAYOUT_CHANGED",
      "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。",
    )
  }
  if (perPage > 20 || rawRecords.length > perPage) {
    throw new OjPageError("LAYOUT_CHANGED", "洛谷记录页每页条数异常，插件已停止解析。")
  }
  if (rawRecords.length === 0 && remoteCount > (options.page - 1) * perPage) {
    throw new OjPageError("PAGE_UNAVAILABLE", "洛谷记录页返回空页但仍有记录，请稍后重试。")
  }
  const records: PluginSyncRecord[] = []
  const seen = new Set<string>()
  for (const raw of rawRecords) {
    const record = asRecord(raw)
    const problem = asRecord(record?.problem)
    const user = asRecord(record?.user)
    if (!record || !problem || !user) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。",
      )
    }
    const rowUid = numericUid(user.uid)
    if (rowUid !== options.expectedUid) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "洛谷记录页里的提交不属于当前登录账号，已停止同步。",
      )
    }
    const submitId = positiveInteger(record.id)
    const submitTime = positiveInteger(record.submitTime)
    const language = nonNegativeInteger(record.language)
    const status =
      typeof record.status === "number" && Number.isSafeInteger(record.status)
        ? record.status
        : undefined
    const title = typeof problem.title === "string" ? problem.title : problem.name
    const pid = typeof problem.pid === "string" ? problem.pid : ""
    if (
      submitId === undefined ||
      submitTime === undefined ||
      language === undefined ||
      status === undefined ||
      !/^[A-Za-z0-9_-]{1,64}$/.test(pid) ||
      typeof title !== "string"
    ) {
      throw new OjPageError(
        "LAYOUT_CHANGED",
        "洛谷记录页结构发生变化，插件无法解析；请升级插件版本。",
      )
    }
    const externalId = String(submitId)
    if (seen.has(externalId)) {
      throw new OjPageError("LAYOUT_CHANGED", "洛谷记录页出现重复提交号，插件已停止解析。")
    }
    seen.add(externalId)
    records.push({
      external_submit_id: externalId,
      problem_key: pid,
      problem_name: title.slice(0, 200),
      verdict: luoguStatusToVerdict(status),
      language: luoguLanguageName(language),
      submitted_at: new Date(submitTime * 1000).toISOString(),
    })
  }
  return {
    remoteCount,
    perPage,
    records,
    hasNext: options.page * perPage < remoteCount,
  }
}

/** QOJ 人机验证 / Cloudflare 挑战页判定（命中后不自动重试）。 */
export function isQojChallenge(html: string): boolean {
  return /Just a moment|cf-chl-|challenge-platform|cf-browser-verification|Attention Required/i.test(
    html,
  )
}

function decodeHtmlEntities(value: string): string {
  const codePoint = (code: number, whole: string): string =>
    Number.isInteger(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&#x([0-9a-f]+);/gi, (whole, hex: string) =>
      codePoint(Number.parseInt(hex, 16), whole),
    )
    .replace(/&#(d+);/g, (whole, decimal: string) => codePoint(Number.parseInt(decimal, 10), whole))
    .replace(/&apos;|&#39;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&")
}

function safeDecodeUriComponent(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

function htmlText(value: string): string {
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim()
}

/** 保留用户名内部空白的文本提取（用于 span.uoj-username）。 */
function htmlRawText(value: string): string {
  return decodeHtmlEntities(value.replace(/<[^>]*>/g, " "))
    .replace(/\u00a0/g, " ")
    .trim()
}

function decodeQojLinkUsername(raw: string): string {
  return safeDecodeUriComponent(decodeHtmlEntities(raw)).trim()
}

function decodeQojDisplayUsername(raw: string): string {
  return htmlRawText(raw)
}

/** QOJ 用户名区分大小写的兜底：先精确，再忽略大小写（登录名展示大小写可能与链接不同）。 */
function sameQojUsername(left: string, right: string): boolean {
  const a = left.trim()
  const b = right.trim()
  return a === b || a.toLowerCase() === b.toLowerCase()
}

const QOJ_USERNAME_ELEMENT_PATTERN =
  /<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bclass=["'][^"']*\buoj-username\b[^"']*["'][^>]*>([\s\S]*?)<\/\1\s*>/i

function qojUsernameElementText(html: string): string | undefined {
  const inner = QOJ_USERNAME_ELEMENT_PATTERN.exec(html)?.[2]
  if (inner === undefined) return undefined
  const name = decodeQojDisplayUsername(inner)
  return name || undefined
}

interface QojProfileLink {
  index: number
  username: string
}

function qojProfileLinks(html: string): QojProfileLink[] {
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
function qojProfileLinkInNav(html: string, index: number): boolean {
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

interface QojCell {
  attrs: string
  html: string
  text: string
}

interface QojRow {
  rowHtml: string
  cells: QojCell[]
}

interface QojHeaderMap {
  language?: number
  time?: number
  verdict?: number
  score?: number
}

function parseQojCells(rowHtml: string): QojCell[] {
  return [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td\s*>/gi)].map((match) => {
    const html = match[2] ?? ""
    return { attrs: match[1] ?? "", html, text: htmlText(html) }
  })
}

function parseQojHeader(html: string): QojHeaderMap {
  const thead = /<thead\b[^>]*>([\s\S]*?)<\/thead\s*>/i.exec(html)?.[1]
  let headerHtml = thead
  if (!headerHtml) {
    const firstRow = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/i.exec(html)?.[1]
    if (firstRow && /<th\b/i.test(firstRow)) headerHtml = firstRow
  }
  if (!headerHtml) return {}
  const labels = [...headerHtml.matchAll(/<(?:th|td)\b([^>]*)>([\s\S]*?)<\/(?:th|td)\s*>/gi)].map(
    (match) => htmlText(match[2] ?? "").toLowerCase(),
  )
  const map: QojHeaderMap = {}
  labels.forEach((raw, index) => {
    const label = raw.replace(/\s+/g, " ").trim()
    if (map.language === undefined && /^(?:language|lang|语言|語言)$/.test(label)) {
      map.language = index
    }
    if (
      map.time === undefined &&
      /^(?:time|submit time|submitted|submitted at|submission time|提交时间|时间)$/.test(label)
    ) {
      map.time = index
    }
    if (map.verdict === undefined && /^(?:result|verdict|status|判题结果|结果|状态)$/.test(label)) {
      map.verdict = index
    }
    if (map.score === undefined && /^(?:score|分数|得分)$/.test(label)) map.score = index
  })
  return map
}

function isQojEmptyRow(row: QojRow): boolean {
  if (row.cells.length !== 1) return false
  const cell = row.cells[0]!
  if (!/\bcolspan\s*=/i.test(cell.attrs)) return false
  const text = cell.text.trim().toLowerCase()
  return text === "" || text === "none" || text === "无"
}

/** 行内出现任意提交数据锚点即按数据行处理，不能因为缺字段就静默丢弃。 */
function hasQojDataAnchor(rowHtml: string): boolean {
  return /\/submission\/\d+|\/user\/profile\/|\/problem\/\d+|\buoj-username\b|\buoj-score\b|<time\b/i.test(
    rowHtml,
  )
}

/** 只跳过明确的表头、空行（colspan / 全空单元格）与分页行。 */
function isQojNonDataRow(row: QojRow): boolean {
  if (row.cells.length === 0) return true
  if (isQojEmptyRow(row)) return true
  if (/<th\b/i.test(row.rowHtml)) return true
  if (hasQojDataAnchor(row.rowHtml)) return false
  if (/<a\b[^>]*\bhref\s*=\s*["'][^"']*[?&](?:amp;)?page=\d+/i.test(row.rowHtml)) return true
  if (
    row.cells.every(
      (cell) => cell.text.trim() === "" && !/<(?:img|svg|input|button)\b/i.test(cell.html),
    )
  ) {
    return true
  }
  return false
}

const QOJ_LANGUAGE_TOKENS = [
  "c",
  "c++",
  "g++",
  "gcc",
  "clang",
  "clang++",
  "msvc",
  "vc++",
  "python",
  "pypy",
  "cpython",
  "py",
  "java",
  "openjdk",
  "kotlin",
  "scala",
  "rust",
  "go",
  "golang",
  "pascal",
  "delphi",
  "fpc",
  "c#",
  "csharp",
  "mono",
  "dotnet",
  ".net",
  "vb",
  "visual basic",
  "javascript",
  "node",
  "nodejs",
  "typescript",
  "js",
  "ts",
  "php",
  "ruby",
  "perl",
  "haskell",
  "ghc",
  "swift",
  "dart",
  "lua",
  "ocaml",
  "f#",
  "fsharp",
  "zig",
  "nim",
  "crystal",
  "julia",
  "fortran",
  "coffeescript",
  "octave",
  "prolog",
  "erlang",
  "elixir",
  "racket",
  "scheme",
  "clojure",
  "groovy",
  "vala",
  "d",
  "r",
  "objective-c",
  "objc",
  "haxe",
  "dlang",
  "brainfuck",
  "text",
  "common lisp",
  "cobol",
  "sql",
  "bash",
  "shell",
  "awk",
  "sed",
  "tcl",
  "verilog",
  "vhdl",
  "vim",
] as const

/** 按已知语言族语义识别语言列（不依赖固定列偏移）。 */
function isQojLanguageText(value: string): boolean {
  const text = decodeHtmlEntities(value)
    .replace(/\u00a0/g, " ")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
  if (!text) return false
  const candidates = text.startsWith("gnu ") ? [text, text.slice(4)] : [text]
  for (const candidate of candidates) {
    for (const token of QOJ_LANGUAGE_TOKENS) {
      if (!candidate.startsWith(token)) continue
      const rest = candidate.slice(token.length)
      if (rest === "" || /^\s/.test(rest) || /^[\d(+._#-]/.test(rest)) return true
    }
  }
  return false
}

function looksLikeQojMetric(text: string): boolean {
  const value = text.trim()
  if (!value) return true
  if (qojTimeToIso(value)) return true
  if (
    /^\d+(?:\.\d+)?\s*(?:ms|s|sec|secs|seconds?|mb|kb|gb|b|bytes?|kib|mib|gib|kb|kbytes?)?$/i.test(
      value,
    )
  ) {
    return true
  }
  return /^\d{4}-\d{2}-\d{2}/.test(value)
}

function qojUsernameFromCell(cell: QojCell): string | undefined {
  const href = /\/user\/profile\/([^"'/?#<>\s]+)/i.exec(cell.html)?.[1]
  if (href) {
    const name = decodeQojLinkUsername(href)
    if (name) return name
  }
  if (/\buoj-username\b/i.test(cell.attrs)) {
    const name = decodeQojDisplayUsername(cell.html)
    if (name) return name
  }
  if (/\buoj-username\b/i.test(cell.html)) {
    const name = qojUsernameElementText(cell.html)
    if (name) return name
  }
  return undefined
}

function extractQojProblem(rowHtml: string): { pid: string; label: string } {
  for (const match of rowHtml.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1]
    if (!hrefRaw) continue
    const pid = /\/problem\/(\d+)/i.exec(decodeHtmlEntities(hrefRaw))?.[1]
    if (!pid) continue
    return { pid, label: htmlText(match[2] ?? "") }
  }
  const pid = /\/problem\/(\d+)/i.exec(rowHtml)?.[1]
  if (pid) return { pid, label: "" }
  throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少题号，插件已停止解析。")
}

function extractQojScoreText(rowHtml: string): string | undefined {
  const match =
    /<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bclass\s*=\s*["'][^"']*\buoj-score\b[^"']*["'][^>]*>([\s\S]*?)<\/\1\s*>/i.exec(
      rowHtml,
    )
  if (!match) return undefined
  return htmlText(match[2] ?? "")
}

function extractQojTimeFromCell(cellHtml: string): string | undefined {
  for (const match of cellHtml.matchAll(/<time\b([^>]*)>([\s\S]*?)<\/time\s*>/gi)) {
    const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1]
    if (datetime) {
      const iso = qojTimeToIso(decodeHtmlEntities(datetime))
      if (iso) return iso
    }
    const iso = qojTimeToIso(htmlText(match[2] ?? ""))
    if (iso) return iso
  }
  return qojTimeToIso(htmlText(cellHtml))
}

function extractQojSubmittedAt(
  rowHtml: string,
  cells: QojCell[],
  header: QojHeaderMap,
): string | undefined {
  if (header.time !== undefined) {
    const mapped = extractQojTimeFromCell(cells[header.time]?.html ?? "")
    if (mapped) return mapped
  }
  for (const match of rowHtml.matchAll(/<time\b([^>]*)>/gi)) {
    const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1]
    if (!datetime) continue
    const iso = qojTimeToIso(decodeHtmlEntities(datetime))
    if (iso) return iso
  }
  for (const match of rowHtml.matchAll(/<time\b[^>]*>([\s\S]*?)<\/time\s*>/gi)) {
    const iso = qojTimeToIso(htmlText(match[1] ?? ""))
    if (iso) return iso
  }
  for (const cell of cells) {
    const iso = qojTimeToIso(cell.text)
    if (iso) return iso
  }
  return undefined
}

function extractQojLanguage(
  cells: QojCell[],
  header: QojHeaderMap,
  submitterIndex: number,
  verdictIndex: number,
): string {
  if (header.language !== undefined) {
    const mapped = cells[header.language]?.text ?? ""
    if (mapped && !looksLikeQojMetric(mapped)) return mapped
  }
  for (let index = 0; index < cells.length; index += 1) {
    if (index === submitterIndex || index === verdictIndex) continue
    const cell = cells[index]!
    if (/\/problem\/\d+/i.test(cell.html)) continue
    if (/\/user\/profile\//i.test(cell.html) || /\buoj-username\b/i.test(cell.html)) continue
    if (/\buoj-score\b/i.test(cell.html) || /\buoj-score\b/i.test(cell.attrs)) continue
    if (isQojLanguageText(cell.text)) return cell.text
  }
  const fallbackIndex = submitterIndex + 4
  const fallbackCell = cells[fallbackIndex]
  if (
    fallbackCell &&
    fallbackIndex !== submitterIndex &&
    fallbackIndex !== verdictIndex &&
    !/\/problem\/\d+/i.test(fallbackCell.html) &&
    !/\buoj-score\b/i.test(fallbackCell.html) &&
    !looksLikeQojMetric(fallbackCell.text)
  ) {
    return fallbackCell.text
  }
  return ""
}

function assertQojRecordUrl(
  raw: string,
  options: { expectedUsername: string; page: number },
): void {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 同步请求地址不合法，已停止同步。")
  }
  if (parsed.origin !== "https://qoj.ac") {
    throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 页面跳转到了非预期站点，已停止同步。")
  }
  const path = parsed.pathname.replace(/\/+$/, "") || "/"
  if (path === "/login") {
    throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。")
  }
  if (path !== "/submissions") {
    throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 页面跳转到了非提交记录页，已停止同步。")
  }
  if (parsed.searchParams.get("page") !== String(options.page)) {
    throw new OjPageError("PAGE_UNAVAILABLE", "QOJ 返回的页码与请求不一致，已停止同步。")
  }
  const submitter = parsed.searchParams.get("submitter")
  if (submitter === null || !sameQojUsername(submitter, options.expectedUsername)) {
    throw new OjPageError(
      "ACCOUNT_MISMATCH",
      "当前 QOJ 账号与同步账号不一致，已停止同步（不会写入数据）。",
    )
  }
}

/** 解析 QOJ /submissions 页面（新旧模板语义锚点；行顺序即页面顺序）。 */
export function parseQojRecordPage(
  html: string,
  options: { expectedUsername: string; page: number; requestedUrl?: string; finalUrl?: string },
): OjRecordPage {
  if (isQojChallenge(html)) {
    throw new OjPageError(
      "CHALLENGE",
      "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
    )
  }
  if (/\/login(?:\?|["'])/i.test(html) && !/\/logout(?:\?|["'])/i.test(html)) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在 QOJ 登录后再同步。")
  }
  if (options.requestedUrl !== undefined) assertQojRecordUrl(options.requestedUrl, options)
  if (options.finalUrl !== undefined) assertQojRecordUrl(options.finalUrl, options)

  const layoutChanged = (): OjPageError =>
    new OjPageError("LAYOUT_CHANGED", "QOJ 提交页结构发生变化，插件无法解析；请升级插件版本。")
  const emptyPage = (): OjRecordPage => ({
    remoteCount: 0,
    perPage: 1,
    records: [],
    hasNext: false,
  })

  const tbodyMatch = /<tbody\b[^>]*>([\s\S]*?)<\/tbody\s*>/i.exec(html)
  const tbody = tbodyMatch ? (tbodyMatch[1] ?? "") : undefined
  const container = tbody ?? html
  const rawRows = [...container.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)].map(
    (match) => match[1] ?? "",
  )
  const rows: QojRow[] = rawRows
    .map((rowHtml) => ({ rowHtml, cells: parseQojCells(rowHtml) }))
    .filter((row) => row.cells.length > 0)

  if (rows.length === 0) {
    if (tbody !== undefined && options.page === 1) return emptyPage()
    throw layoutChanged()
  }
  if (rows.length === 1 && isQojEmptyRow(rows[0]!)) {
    if (options.page === 1) return emptyPage()
    throw layoutChanged()
  }
  // 含数据锚点的畸形行必须进入字段校验并抛 LAYOUT_CHANGED，不得被过滤静默少上传。
  const dataRows = rows.filter((row) => !isQojNonDataRow(row))
  if (dataRows.length === 0) throw layoutChanged()

  const header = parseQojHeader(html)
  const records: PluginSyncRecord[] = []
  const seen = new Set<string>()
  for (const row of dataRows) {
    const { rowHtml, cells } = row
    let submitterIndex = -1
    let submitter = ""
    for (let index = 0; index < cells.length; index += 1) {
      const name = qojUsernameFromCell(cells[index]!)
      if (name) {
        submitterIndex = index
        submitter = name
        break
      }
    }
    if (submitterIndex < 0 || !submitter) throw layoutChanged()
    const submitId =
      /\/submission\/(\d+)/i.exec(rowHtml)?.[1] ??
      htmlText(cells[0]?.html ?? "")
        .replace(/^#/, "")
        .replace(/\s+/g, "")
    if (!/^[1-9][0-9]*$/.test(submitId)) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少提交号，插件已停止解析。")
    }
    const { pid, label } = extractQojProblem(rowHtml)

    const verdictIndex = header.verdict ?? header.score ?? submitterIndex + 1
    let verdict: PluginVerdict | undefined
    let verdictPresent = false
    const scoreText = extractQojScoreText(rowHtml)
    if (scoreText) {
      const numeric = Number(scoreText.replace(/,/g, ""))
      if (Number.isFinite(numeric)) {
        verdict = numeric >= 100 ? "AC" : "UNKNOWN"
        verdictPresent = true
      }
    }
    if (!verdictPresent) {
      const primaryText = cells[verdictIndex]?.text ?? ""
      if (primaryText) {
        verdictPresent = true
        verdict = qojVerdictFromText(primaryText)
      }
      if (!verdict || verdict === "UNKNOWN") {
        for (let index = 0; index < cells.length; index += 1) {
          if (index === submitterIndex || index === verdictIndex) continue
          const cell = cells[index]!
          if (/\/problem\/\d+/i.test(cell.html)) continue
          if (/\buoj-score\b/i.test(cell.html)) continue
          const candidate = qojVerdictFromText(cell.text)
          if (candidate !== "UNKNOWN") {
            verdict = candidate
            verdictPresent = true
            break
          }
        }
      }
    }
    if (!verdictPresent || !verdict) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少判题结果，插件已停止解析。")
    }

    const languageName = extractQojLanguage(cells, header, submitterIndex, verdictIndex)
    if (!languageName) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少语言信息，插件已停止解析。")
    }
    const submittedAt = extractQojSubmittedAt(rowHtml, cells, header)
    if (!submittedAt) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页缺少合法的提交时间，插件已停止解析。")
    }
    // 字段齐全后才判账号归属：畸形行优先报结构错误，不把缺字段误报成账号不符。
    if (!sameQojUsername(submitter, options.expectedUsername)) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "当前 QOJ 账号与同步账号不一致，已停止同步（不会写入数据）。",
      )
    }
    if (seen.has(submitId)) {
      throw new OjPageError("LAYOUT_CHANGED", "QOJ 提交页出现重复提交号，插件已停止解析。")
    }
    seen.add(submitId)
    records.push({
      external_submit_id: submitId,
      problem_key: pid,
      problem_name: (label && label !== pid ? label : "#" + pid).slice(0, 200),
      verdict,
      language: languageName,
      submitted_at: submittedAt,
    })
  }
  const hasNext = new RegExp("(?:[?&]|&amp;)page=" + (options.page + 1) + "(?:[^0-9]|$)", "i").test(
    html,
  )
  return { remoteCount: records.length, perPage: Math.max(1, records.length), records, hasNext }
}

// =============================================================================
// AtCoder 提交历史（插件内完成抓取；服务端不抓）
// =============================================================================

/** AtCoder 人机验证/拦截页判定（命中后不自动重试）。 */
export function isAtCoderChallenge(html: string): boolean {
  return /Just a moment|cf-chl-|challenge-platform|cf-browser-verification|Attention Required|Sorry, you have been blocked|Checking your browser/i.test(
    html,
  )
}

/** AtCoder 登录页判定：表单/标题/输入字段特征，不靠正文里任意 /login 链接。 */
export function isAtCoderLoginPage(html: string): boolean {
  if (/<form\b[^>]*\baction\s*=\s*["'][^"']*\/login(?:\?[^"']*)?["']/i.test(html)) return true
  if (/<title\b[^>]*>[^<]*(?:ログイン|Login|Sign in)[^<]*<\/title>/i.test(html)) return true
  if (
    /<input\b[^>]*\bname\s*=\s*["']username["']/i.test(html) &&
    /<input\b[^>]*\bname\s*=\s*["']password["']/i.test(html)
  ) {
    return true
  }
  return false
}

function atCoderLoginError(): OjPageError {
  return new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。")
}

function atCoderChallengeError(): OjPageError {
  return new OjPageError(
    "CHALLENGE",
    "AtCoder 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
  )
}

function decodeAtCoderSegment(raw: string): string {
  return safeDecodeUriComponent(decodeHtmlEntities(raw)).trim()
}

/** AtCoder 展示时间（JST，YYYY-MM-DD HH:mm:ss+0900 或 datetime ISO）→ ISO UTC；非法返回 undefined。 */
export function atcoderTimeToIso(value: string): string | undefined {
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
    /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?\s*(Z|[+-]\d{2}:?\d{2})$/i.exec(
      text,
    )
  if (zoned) {
    const year = Number(zoned[1])
    const month = Number(zoned[2])
    const day = Number(zoned[3])
    const hour = Number(zoned[4])
    const minute = Number(zoned[5])
    const second = Number(zoned[6])
    if (!validParts(year, month, day, hour, minute, second)) return undefined
    const millis = zoned[7] ? "." + zoned[7].padEnd(3, "0") : ""
    const rawOffset = zoned[8]!.toUpperCase()
    const offset =
      rawOffset === "Z"
        ? "Z"
        : rawOffset.includes(":")
          ? rawOffset
          : rawOffset.slice(0, 3) + ":" + rawOffset.slice(3)
    const normalized =
      zoned[1] +
      "-" +
      zoned[2] +
      "-" +
      zoned[3] +
      "T" +
      zoned[4] +
      ":" +
      zoned[5] +
      ":" +
      zoned[6] +
      millis +
      offset
    const milliseconds = Date.parse(normalized)
    return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : undefined
  }
  const local = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})$/.exec(text)
  if (!local) return undefined
  const year = Number(local[1])
  const month = Number(local[2])
  const day = Number(local[3])
  const hour = Number(local[4])
  const minute = Number(local[5])
  const second = Number(local[6])
  if (!validParts(year, month, day, hour, minute, second)) return undefined
  const milliseconds = Date.UTC(year, month - 1, day, hour - 9, minute, second)
  return Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : undefined
}

const ATCODER_VERDICT_WORDS: Readonly<Record<string, PluginVerdict>> = {
  AC: "AC",
  ACCEPTED: "AC",
  WA: "WRONG_ANSWER",
  "WRONG ANSWER": "WRONG_ANSWER",
  TLE: "TIME_LIMIT_EXCEEDED",
  "TIME LIMIT EXCEEDED": "TIME_LIMIT_EXCEEDED",
  MLE: "MEMORY_LIMIT_EXCEEDED",
  "MEMORY LIMIT EXCEEDED": "MEMORY_LIMIT_EXCEEDED",
  OLE: "OUTPUT_LIMIT_EXCEEDED",
  "OUTPUT LIMIT EXCEEDED": "OUTPUT_LIMIT_EXCEEDED",
  PE: "PRESENTATION_ERROR",
  "PRESENTATION ERROR": "PRESENTATION_ERROR",
  RE: "RUNTIME_ERROR",
  "RUNTIME ERROR": "RUNTIME_ERROR",
  CE: "COMPILE_ERROR",
  "COMPILE ERROR": "COMPILE_ERROR",
  "COMPILATION ERROR": "COMPILE_ERROR",
  WJ: "UNKNOWN",
  WR: "UNKNOWN",
  JUDGING: "UNKNOWN",
  "WAITING FOR JUDGING": "UNKNOWN",
  "IN QUEUE": "UNKNOWN",
  QUEUED: "UNKNOWN",
  PENDING: "UNKNOWN",
  IE: "UNKNOWN",
}

function classifyAtCoderVerdict(value: string): { verdict: PluginVerdict; recognized: boolean } {
  const text = decodeHtmlEntities(value)
    .replace(/\u00a0/g, " ")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase()
  if (!text) return { verdict: "UNKNOWN", recognized: false }
  if (Object.prototype.hasOwnProperty.call(ATCODER_VERDICT_WORDS, text)) {
    return { verdict: ATCODER_VERDICT_WORDS[text]!, recognized: true }
  }
  return { verdict: "UNKNOWN", recognized: false }
}

/** AtCoder 判题文本/状态码 → 统一枚举（未知文本归 UNKNOWN）。 */
export function atcoderVerdictFromText(value: string): PluginVerdict {
  return classifyAtCoderVerdict(value).verdict
}

interface AtCoderHeaderMap {
  time?: number
  task?: number
  user?: number
  language?: number
  verdict?: number
}

function parseAtCoderHeader(html: string): AtCoderHeaderMap {
  const thead = /<thead\b[^>]*>([\s\S]*?)<\/thead\s*>/i.exec(html)?.[1]
  let headerHtml = thead
  if (!headerHtml) {
    const firstRow = /<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/i.exec(html)?.[1]
    if (firstRow && /<th\b/i.test(firstRow)) headerHtml = firstRow
  }
  if (!headerHtml) return {}
  const labels = [...headerHtml.matchAll(/<(?:th|td)\b([^>]*)>([\s\S]*?)<\/(?:th|td)\s*>/gi)].map(
    (match) => htmlText(match[2] ?? "").toLowerCase(),
  )
  const map: AtCoderHeaderMap = {}
  labels.forEach((raw, index) => {
    const label = raw.replace(/\s+/g, " ").trim()
    if (
      map.time === undefined &&
      /^(?:submission time|submit time|time|提出日時|提出時間|時間)$/.test(label)
    ) {
      map.time = index
    }
    if (map.task === undefined && /^(?:task|problem|問題|タスク)$/.test(label)) map.task = index
    if (map.user === undefined && /^(?:user|username|ユーザー|ユーザ|提出者)$/.test(label)) {
      map.user = index
    }
    if (map.language === undefined && /^(?:language|言語)$/.test(label)) map.language = index
    if (
      map.verdict === undefined &&
      /^(?:status|result|verdict|judge|結果|ステータス|判定)$/.test(label)
    ) {
      map.verdict = index
    }
  })
  return map
}

function atCoderAnchors(html: string): Array<{ attrs: string; href: string; text: string }> {
  const anchors: Array<{ attrs: string; href: string; text: string }> = []
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1]
    if (!hrefRaw) continue
    anchors.push({
      attrs: match[1] ?? "",
      href: decodeHtmlEntities(hrefRaw),
      text: htmlText(match[2] ?? ""),
    })
  }
  return anchors
}

function atCoderRows(html: string): string[] {
  const tbodies = [...html.matchAll(/<tbody\b[^>]*>([\s\S]*?)<\/tbody\s*>/gi)].map(
    (match) => match[1] ?? "",
  )
  const containers = tbodies.length > 0 ? tbodies : [html]
  const rows: string[] = []
  for (const container of containers) {
    for (const match of container.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr\s*>/gi)) {
      rows.push(match[1] ?? "")
    }
  }
  return rows
}

function atCoderHasNextPage(html: string, page: number): boolean {
  const target = page + 1
  for (const match of html.matchAll(/<a\b[^>]*\bhref\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const href = decodeHtmlEntities(match[1] ?? "")
    try {
      const url = new URL(href, "https://atcoder.jp")
      if (url.origin !== "https://atcoder.jp") continue
      if (!/\/submissions\/?$/.test(url.pathname)) continue
      if (url.searchParams.get("page") === String(target)) return true
    } catch {
      /* 忽略坏链接，继续看其它分页链接 */
    }
  }
  return new RegExp("(?:[?&]|&amp;)page=" + target + "(?:[^0-9]|$)", "i").test(html)
}

/**
 * 解析 AtCoder 用户历史页里的参赛链接：/contests/<contest> 或
 * /contests/<contest>/submissions?...；按出现顺序去重，排除 archive。
 */
export function parseAtCoderHistoryContests(html: string): string[] {
  if (isAtCoderChallenge(html)) throw atCoderChallengeError()
  if (isAtCoderLoginPage(html)) throw atCoderLoginError()
  const contests: string[] = []
  const seen = new Set<string>()
  for (const anchor of atCoderAnchors(html)) {
    let url: URL
    try {
      url = new URL(anchor.href, "https://atcoder.jp")
    } catch {
      continue
    }
    if (url.origin !== "https://atcoder.jp") continue
    const match = /^\/contests\/([^/]+)(?:\/submissions)?\/?$/.exec(url.pathname)
    if (!match) continue
    const contest = decodeAtCoderSegment(match[1] ?? "")
    if (!contest) continue
    if (contest.toLowerCase() === "archive") continue
    if (seen.has(contest)) continue
    seen.add(contest)
    contests.push(contest)
  }
  return contests
}

/** 当前登录 AtCoder 用户：只在导航/下拉/设置菜单/staff 区认 /users/<name>，避免题面他人链接。 */
export function parseAtCoderCurrentUsername(html: string): string {
  if (isAtCoderChallenge(html)) throw atCoderChallengeError()
  if (isAtCoderLoginPage(html)) throw atCoderLoginError()
  interface Candidate {
    name: string
    priority: number
    index: number
  }
  const candidates: Candidate[] = []
  const lowerHtml = html.toLowerCase()
  for (const match of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a\s*>/gi)) {
    const hrefRaw = /\bhref\s*=\s*["']([^"']*)["']/i.exec(match[1] ?? "")?.[1]
    if (!hrefRaw) continue
    const href = decodeHtmlEntities(hrefRaw)
    const raw = /(?:^|\/)users\/([^"'/?#<>\s]+)/i.exec(href)?.[1]
    if (!raw) continue
    const name = decodeAtCoderSegment(raw)
    if (!name) continue
    const index = match.index ?? 0
    const before = lowerHtml.slice(Math.max(0, index - 4000), index)
    const lastNavOpen = Math.max(before.lastIndexOf("<nav"), before.lastIndexOf("<header"))
    const lastNavClose = Math.max(before.lastIndexOf("</nav>"), before.lastIndexOf("</header"))
    let priority = 0
    if (lastNavOpen > lastNavClose) {
      priority = 4
    } else {
      // 只看最近一个容器闭合标签之后的内容，避免把已经结束的菜单当作当前链接的上下文。
      const lastClose = Math.max(
        before.lastIndexOf("</div>"),
        before.lastIndexOf("</ul>"),
        before.lastIndexOf("</section>"),
        before.lastIndexOf("</aside>"),
        lastNavClose,
      )
      const tail = lastClose >= 0 ? before.slice(lastClose) : before
      if (
        /\b(?:class|id)\s*=\s*["'][^"']*(?:navbar|nav-item|nav-link|navigation)[^"']*["']/i.test(
          tail,
        )
      ) {
        priority = 4
      } else if (
        /\b(?:class|id)\s*=\s*["'][^"']*(?:dropdown|settings|account|user-menu|profile-menu)[^"']*["']/i.test(
          tail,
        )
      ) {
        priority = 3
      } else if (/\b(?:class|id)\s*=\s*["'][^"']*staff[^"']*["']/i.test(tail)) {
        priority = 2
      }
    }
    if (priority > 0) candidates.push({ name, priority, index })
  }
  if (candidates.length === 0) throw atCoderLoginError()
  const bestPriority = Math.max(...candidates.map((item) => item.priority))
  const best = candidates.filter((item) => item.priority === bestPriority).at(-1)
  if (!best) throw atCoderLoginError()
  return best.name
}

function fnv1a32Hex(input: string): string {
  let hash = 0x811c9dc5
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash.toString(16).padStart(8, "0")
}

/** 行内没有数字提交号时的稳定 id：contest+task+提交时间+页内同元组序号；超长用短哈希。 */
function atCoderFallbackSubmitId(
  contest: string,
  taskId: string,
  submittedAt: string,
  occurrence: number,
): string {
  const base = contest + ":" + taskId + ":" + submittedAt + ":" + String(occurrence)
  const readable =
    "atc:" +
    contest +
    ":" +
    taskId +
    ":" +
    String(Math.floor(Date.parse(submittedAt) / 1000)) +
    ":" +
    String(occurrence)
  if (readable.length <= 64) return readable
  return "atc:" + fnv1a32Hex(base + "#0") + ":" + fnv1a32Hex(base + "#1") + ":" + String(occurrence)
}

export interface AtCoderSubmissionsResult {
  records: PluginSyncRecord[]
  hasNext: boolean
}

function assertAtCoderSubmissionUrl(
  raw: string,
  options: { contest: string; expectedUsername: string; page: number },
): void {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 同步请求地址不合法，已停止同步。")
  }
  if (parsed.origin !== "https://atcoder.jp") {
    throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面跳转到了非预期站点，已停止同步。")
  }
  const path = parsed.pathname.replace(/\/+$/, "")
  if (path === "/login") throw atCoderLoginError()
  const expectedPath = "/contests/" + encodeURIComponent(options.contest) + "/submissions"
  const decodedPath = safeDecodeUriComponent(path)
  if (decodedPath !== expectedPath) {
    throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面跳转到了非提交记录页，已停止同步。")
  }
  const pageParam = parsed.searchParams.get("page")
  if (options.page > 1) {
    if (pageParam !== String(options.page)) {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 返回的页码与请求不一致，已停止同步。")
    }
  } else if (pageParam !== null && pageParam !== "1") {
    throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 返回的页码与请求不一致，已停止同步。")
  }
  const submitter = parsed.searchParams.get("f.User")
  if (submitter === null || !sameQojUsername(submitter, options.expectedUsername)) {
    throw new OjPageError(
      "ACCOUNT_MISMATCH",
      "当前 AtCoder 账号与同步账号不一致，已停止同步（不会写入数据）。",
    )
  }
}

/** 解析 AtCoder 单个 contest 的 /submissions 页面（按表头/行内语义锚点，保留语言原文）。 */
export function parseAtCoderSubmissionsPage(
  html: string,
  options: {
    expectedUsername: string
    contest: string
    page?: number
    requestedUrl?: string
    finalUrl?: string
  },
): AtCoderSubmissionsResult {
  if (isAtCoderChallenge(html)) throw atCoderChallengeError()
  if (isAtCoderLoginPage(html)) throw atCoderLoginError()
  const page = options.page ?? 1
  if (options.requestedUrl !== undefined) {
    assertAtCoderSubmissionUrl(options.requestedUrl, {
      contest: options.contest,
      expectedUsername: options.expectedUsername,
      page,
    })
  }
  if (options.finalUrl !== undefined) {
    assertAtCoderSubmissionUrl(options.finalUrl, {
      contest: options.contest,
      expectedUsername: options.expectedUsername,
      page,
    })
  }
  const header = parseAtCoderHeader(html)
  const rows: Array<{ rowHtml: string; cells: QojCell[] }> = atCoderRows(html)
    .map((rowHtml) => ({ rowHtml, cells: parseQojCells(rowHtml) }))
    .filter((row) => row.cells.length > 0)
  const dataRows = rows.filter((row) =>
    /\/contests\/[^"'\s]+\/tasks\/[^"'\s]+|\/submissions\/\d+|\/users\/[^"'\s]+/i.test(row.rowHtml),
  )
  if (dataRows.length === 0) return { records: [], hasNext: false }
  const records: PluginSyncRecord[] = []
  const seen = new Set<string>()
  const tupleCounts = new Map<string, number>()
  for (const { rowHtml, cells } of dataRows) {
    // 提交者
    let submitter = ""
    if (header.user !== undefined) {
      const cell = cells[header.user]
      if (cell) {
        const href = atCoderAnchors(cell.html)
          .map((anchor) => /\/users\/([^"'/?#<>\s]+)/i.exec(anchor.href)?.[1])
          .find((value) => value !== undefined)
        if (href) submitter = decodeAtCoderSegment(href)
      }
    }
    if (!submitter) {
      const href = atCoderAnchors(rowHtml)
        .map((anchor) => /\/users\/([^"'/?#<>\s]+)/i.exec(anchor.href)?.[1])
        .find((value) => value !== undefined)
      if (href) submitter = decodeAtCoderSegment(href)
    }
    if (!submitter) {
      throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少提交者，插件已停止解析。")
    }
    if (!sameQojUsername(submitter, options.expectedUsername)) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "当前 AtCoder 账号与同步账号不一致，已停止同步（不会写入数据）。",
      )
    }
    // 题目（task id，如 abc001_a）
    let taskId = ""
    let contest = ""
    let label = ""
    const taskSources =
      header.task !== undefined && cells[header.task]
        ? [cells[header.task]!.html, rowHtml]
        : [rowHtml]
    let foundTask = false
    for (const source of taskSources) {
      for (const anchor of atCoderAnchors(source)) {
        const match = /\/contests\/([^/?#]+)\/tasks\/([^/?#]+)/i.exec(anchor.href)
        if (!match) continue
        contest = decodeAtCoderSegment(match[1] ?? "")
        taskId = decodeAtCoderSegment(match[2] ?? "")
        label = anchor.text
        if (taskId) {
          foundTask = true
          break
        }
      }
      if (foundTask) break
    }
    if (!foundTask || !taskId) {
      throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少题目链接，插件已停止解析。")
    }
    if (!contest) contest = options.contest
    // 提交时间
    let submittedAt: string | undefined
    const timeCell = header.time !== undefined ? cells[header.time] : undefined
    if (timeCell) submittedAt = atCoderTimeFromCell(timeCell.html)
    if (!submittedAt) {
      for (const match of rowHtml.matchAll(/<time\b([^>]*)>/gi)) {
        const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1]
        if (!datetime) continue
        submittedAt = atcoderTimeToIso(datetime)
        if (submittedAt) break
      }
    }
    if (!submittedAt) {
      for (const match of rowHtml.matchAll(/<time\b[^>]*>([\s\S]*?)<\/time\s*>/gi)) {
        submittedAt = atcoderTimeToIso(htmlText(match[1] ?? ""))
        if (submittedAt) break
      }
    }
    if (!submittedAt) {
      for (const cell of cells) {
        submittedAt = atcoderTimeToIso(cell.text)
        if (submittedAt) break
      }
    }
    if (!submittedAt) {
      throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少合法的提交时间，插件已停止解析。")
    }
    // 判题：label-success 优先，其次表头/语义文本
    let verdict: PluginVerdict | undefined
    if (/<[a-zA-Z][^>]*\bclass\s*=\s*["'][^"']*\blabel-success\b[^"']*["'][^>]*>/i.test(rowHtml)) {
      verdict = "AC"
    }
    if (!verdict && header.verdict !== undefined) {
      const classified = classifyAtCoderVerdict(cells[header.verdict]?.text ?? "")
      if (classified.recognized) verdict = classified.verdict
    }
    if (!verdict) {
      for (const cell of cells) {
        if (/\/tasks\//i.test(cell.html) || /\/users\//i.test(cell.html)) continue
        if (/<time\b/i.test(cell.html)) continue
        const classified = classifyAtCoderVerdict(cell.text)
        if (classified.recognized) {
          verdict = classified.verdict
          break
        }
      }
    }
    if (!verdict) {
      for (const match of rowHtml.matchAll(
        /<span\b[^>]*\bclass\s*=\s*["'][^"']*\blabel\b[^"']*["'][^>]*>([\s\S]*?)<\/span\s*>/gi,
      )) {
        const classified = classifyAtCoderVerdict(htmlText(match[1] ?? ""))
        if (classified.recognized) {
          verdict = classified.verdict
          break
        }
      }
    }
    if (!verdict) {
      throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少判题结果，插件已停止解析。")
    }
    // 数字提交号（存在则直接用）
    const numericSubmitId = /\/submissions\/(\d+)/i.exec(rowHtml)?.[1]
    // 语言：表头/语言链接锚文本，保持原文
    let languageName = ""
    if (header.language !== undefined) languageName = cells[header.language]?.text ?? ""
    if (!languageName) {
      for (const anchor of atCoderAnchors(rowHtml)) {
        if (!/\/submissions\/\d+(?:[/?#]|$)/i.test(anchor.href)) continue
        const text = anchor.text
        if (!text) continue
        if (/^(?:detail|詳細|submission|提出)$/i.test(text)) continue
        if (atcoderTimeToIso(text)) continue
        if (numericSubmitId && text === numericSubmitId) continue
        languageName = text
        break
      }
    }
    if (!languageName) {
      const excluded = new Set<number>()
      if (header.task !== undefined) excluded.add(header.task)
      if (header.user !== undefined) excluded.add(header.user)
      if (header.verdict !== undefined) excluded.add(header.verdict)
      if (header.time !== undefined) excluded.add(header.time)
      for (let index = 0; index < cells.length; index += 1) {
        if (excluded.has(index)) continue
        const cell = cells[index]!
        if (
          /\/tasks\//i.test(cell.html) ||
          /\/users\//i.test(cell.html) ||
          /<time\b/i.test(cell.html)
        ) {
          continue
        }
        const text = cell.text
        if (!text) continue
        if (/\d+\s*(?:ms|s|sec|seconds?|mb|kb|gb|b|bytes?|kib|mib|pts?)?$/i.test(text)) continue
        if (/^(?:detail|詳細)$/i.test(text)) continue
        if (label && text === label) continue
        if (numericSubmitId && text === numericSubmitId) continue
        if (classifyAtCoderVerdict(text).recognized) continue
        languageName = text
        break
      }
    }
    if (!languageName) {
      throw new OjPageError("LAYOUT_CHANGED", "AtCoder 提交页缺少语言信息，插件已停止解析。")
    }
    const tupleKey = contest + ":" + taskId + ":" + submittedAt
    const occurrence = tupleCounts.get(tupleKey) ?? 0
    tupleCounts.set(tupleKey, occurrence + 1)
    let externalId =
      numericSubmitId ?? atCoderFallbackSubmitId(contest, taskId, submittedAt, occurrence)
    if (externalId.length > 64) {
      externalId = atCoderFallbackSubmitId(contest, taskId, submittedAt, occurrence)
    }
    if (seen.has(externalId)) continue
    seen.add(externalId)
    const record: PluginSyncRecord = {
      external_submit_id: externalId,
      problem_key: taskId,
      verdict,
      language: languageName,
      submitted_at: submittedAt,
    }
    if (label) record.problem_name = label.slice(0, 200)
    records.push(record)
  }
  const hasNext = records.length > 0 && atCoderHasNextPage(html, page)
  return { records, hasNext }
}

function atCoderTimeFromCell(cellHtml: string): string | undefined {
  for (const match of cellHtml.matchAll(/<time\b([^>]*)>/gi)) {
    const datetime = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(match[1] ?? "")?.[1]
    if (!datetime) continue
    const iso = atcoderTimeToIso(datetime)
    if (iso) return iso
  }
  for (const match of cellHtml.matchAll(/<time\b[^>]*>([\s\S]*?)<\/time\s*>/gi)) {
    const iso = atcoderTimeToIso(htmlText(match[1] ?? ""))
    if (iso) return iso
  }
  return atcoderTimeToIso(htmlText(cellHtml))
}

/** AtCoder 历史页 URL（固定模板，参数只来自已校验 origin/账号）。 */
export function buildAtCoderHistoryUrl(origin: string, account: string): string {
  const base = assertOjOrigin("ATCODER", origin)
  return base + "/users/" + encodeURIComponent(account) + "/history"
}

/** AtCoder 单 contest 提交页 URL（page>1 追加 &page=N）。 */
export function buildAtCoderSubmissionsUrl(
  origin: string,
  contest: string,
  account: string,
  page: number,
): string {
  const base = assertOjOrigin("ATCODER", origin)
  const stem = base + "/contests/" + encodeURIComponent(contest) + "/submissions"
  const query = "?f.User=" + encodeURIComponent(account)
  return page > 1 ? stem + query + "&page=" + String(page) : stem + query
}

function createAtCoderOjPageSource(options: OjPageSourceOptions): PluginPageSource {
  const origin = assertOjOrigin("ATCODER", options.origin)
  const account = options.account.trim()
  if (!account) {
    throw new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。")
  }
  const perPage = options.perPage ?? PLUGIN_PER_PAGE_LIMITS.ATCODER
  const maxPages = OJ_MAX_PAGES.ATCODER
  const retrySleep = options.retrySleep ?? defaultRetrySleep

  interface AtCoderSourceState {
    contests: string[] | null
    contestIndex: number
    currentContest: string | null
    contestPage: number
    buffer: PluginSyncRecord[]
    seenIds: Set<string>
    exhausted: boolean
  }
  const freshState = (): AtCoderSourceState => ({
    contests: null,
    contestIndex: 0,
    currentContest: null,
    contestPage: 1,
    buffer: [],
    seenIds: new Set(),
    exhausted: false,
  })
  let state = freshState()
  let generation = 0
  let queue: Promise<void> = Promise.resolve()
  const pages = new Map<number, PluginPageSlice>()
  const pending = new Map<number, Promise<PluginPageSlice>>()

  const stale = (): OjPageError =>
    new OjPageError("PAGE_UNAVAILABLE", "AtCoder 提交页抓取已重置，请重试。")

  const fetchHtmlOnce = async (url: string): Promise<{ html: string; finalUrl: string }> => {
    const response = await options.fetchPage(url)
    const html = response.text
    if (isAtCoderChallenge(html)) throw atCoderChallengeError()
    const finalUrl = response.url || url
    let parsed: URL | undefined
    try {
      parsed = new URL(finalUrl)
    } catch {
      parsed = undefined
    }
    if (parsed) {
      if (parsed.origin !== "https://atcoder.jp") {
        throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 页面跳转到了非预期站点，已停止同步。")
      }
      const path = parsed.pathname.replace(/\/+$/, "") || "/"
      if (path === "/login" || path.startsWith("/login/")) throw atCoderLoginError()
    }
    if (isAtCoderLoginPage(html)) throw atCoderLoginError()
    if (response.status === 401 || response.status === 403) {
      throw new OjPageError(
        "LOGIN_REQUIRED",
        "AtCoder 登录态已失效或访问被拒绝，请重新登录后再同步。",
      )
    }
    if (response.status === 404) {
      throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 记录页暂时不可用，请稍后重试。")
    }
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError(
        "PAGE_UNAVAILABLE",
        "AtCoder 记录页返回 HTTP " + response.status + "，请稍后重试。",
      )
    }
    return { html, finalUrl }
  }

  const fetchHtmlWithRetry = async (url: string): Promise<{ html: string; finalUrl: string }> => {
    let retries = 0
    for (;;) {
      try {
        return await fetchHtmlOnce(url)
      } catch (error) {
        if (!isTransientFetchError(error) || retries >= PLUGIN_PAGE_FETCH_RETRIES) throw error
        retries += 1
        await retrySleep(PLUGIN_PAGE_RETRY_BASE_MS * 2 ** (retries - 1))
      }
    }
  }

  const assertGeneration = (gen: number): void => {
    if (gen !== generation) throw stale()
  }

  const loadContests = async (currentState: AtCoderSourceState, gen: number): Promise<string[]> => {
    if (currentState.contests !== null) return currentState.contests
    const url = buildAtCoderHistoryUrl(origin, account)
    const { html, finalUrl } = await fetchHtmlWithRetry(url)
    assertGeneration(gen)
    let parsedFinal: URL | undefined
    try {
      parsedFinal = new URL(finalUrl)
    } catch {
      parsedFinal = undefined
    }
    if (parsedFinal) {
      const expectedPath = "/users/" + encodeURIComponent(account) + "/history"
      if (safeDecodeUriComponent(parsedFinal.pathname.replace(/\/+$/, "")) !== expectedPath) {
        throw new OjPageError("PAGE_UNAVAILABLE", "AtCoder 历史页跳转到了非预期地址，已停止同步。")
      }
    }
    const contests = parseAtCoderHistoryContests(html)
    assertGeneration(gen)
    currentState.contests = contests
    return contests
  }

  const fetchNextRawBatch = async (
    currentState: AtCoderSourceState,
    gen: number,
  ): Promise<PluginSyncRecord[]> => {
    const contests = await loadContests(currentState, gen)
    assertGeneration(gen)
    while (currentState.contestIndex < contests.length) {
      const contest = contests[currentState.contestIndex]!
      if (currentState.currentContest !== contest) {
        currentState.currentContest = contest
        currentState.contestPage = 1
      }
      const page = currentState.contestPage
      const url = buildAtCoderSubmissionsUrl(origin, contest, account, page)
      const { html, finalUrl } = await fetchHtmlWithRetry(url)
      assertGeneration(gen)
      const parsed = parseAtCoderSubmissionsPage(html, {
        expectedUsername: account,
        contest,
        page,
        requestedUrl: url,
        finalUrl,
      })
      assertGeneration(gen)
      if (parsed.records.length === 0) {
        // 空页（含“没有提交”提示）按该 contest 结束处理，避免陈旧分页链接把同步卡死。
        currentState.contestIndex += 1
        currentState.currentContest = null
        currentState.contestPage = 1
        if (currentState.contestIndex >= contests.length) currentState.exhausted = true
        continue
      }
      if (parsed.hasNext) {
        currentState.contestPage = page + 1
      } else {
        currentState.contestIndex += 1
        currentState.currentContest = null
        currentState.contestPage = 1
        if (currentState.contestIndex >= contests.length) currentState.exhausted = true
      }
      return parsed.records
    }
    currentState.exhausted = true
    return []
  }

  const generateLogicalPage = async (
    currentState: AtCoderSourceState,
    gen: number,
  ): Promise<PluginPageSlice> => {
    const records: PluginSyncRecord[] = []
    while (records.length < perPage) {
      if (currentState.buffer.length > 0) {
        records.push(currentState.buffer.shift()!)
        continue
      }
      if (currentState.exhausted) break
      const raw = await fetchNextRawBatch(currentState, gen)
      assertGeneration(gen)
      for (const record of raw) {
        if (currentState.seenIds.has(record.external_submit_id)) continue
        currentState.seenIds.add(record.external_submit_id)
        currentState.buffer.push(record)
      }
    }
    const hasNext =
      records.length > 0 && (currentState.buffer.length > 0 || !currentState.exhausted)
    return { records, hasNext }
  }

  const load = (page: number): Promise<PluginPageSlice> => {
    const cached = pages.get(page)
    if (cached) return Promise.resolve(cached)
    const inFlight = pending.get(page)
    if (inFlight) return inFlight
    const gen = generation
    const stateForGen = state
    const previous = queue
    const task = previous
      .catch(() => undefined)
      .then(async () => {
        assertGeneration(gen)
        // 暂停续传/瞬时错误重试会新建 source 并直接从 expected_page>1 开始：
        // 顺序重建 1..page 的逻辑页并缓存，不跳过、不重复抓取，再返回目标页。
        while (pages.size < page) {
          const nextPage = pages.size + 1
          const slice = await generateLogicalPage(stateForGen, gen)
          assertGeneration(gen)
          pages.set(nextPage, slice)
          if (slice.records.length === 0 && !slice.hasNext) {
            // 远端已经没有更多记录：剩余请求页用空页占位，交回执/上层判定，不在这里死循环。
            while (pages.size < page) {
              pages.set(pages.size + 1, { records: [], hasNext: false })
            }
          }
        }
        return pages.get(page)!
      })
    const wrapped = task.then(
      (slice) => {
        if (pending.get(page) === wrapped) pending.delete(page)
        return slice
      },
      (error) => {
        if (pending.get(page) === wrapped) pending.delete(page)
        throw error
      },
    )
    pending.set(page, wrapped)
    queue = wrapped.then(
      () => undefined,
      () => undefined,
    )
    return wrapped
  }

  return {
    platform: "ATCODER",
    perPage,
    async remoteCount() {
      // AtCoder 需汇总多个 contest 才有总量：按未知(0)上报，由逐页 has_next 收尾。
      return 0
    },
    async fetchPage(page: number): Promise<PluginPageSlice> {
      if (!Number.isInteger(page) || page < 1 || page > maxPages) {
        throw new OjPageError(
          "PAGE_LIMIT",
          "AtCoder 提交记录超过单次同步页数上限（" + maxPages + " 页），本次已停止。",
        )
      }
      return load(page)
    },
    prefetch(page: number) {
      if (!Number.isInteger(page) || page < 1 || page > maxPages) return
      if (page > pages.size + 1) return
      if (pages.has(page) || pending.has(page)) return
      void load(page).catch(() => {})
    },
    reset() {
      generation += 1
      state = freshState()
      pages.clear()
      pending.clear()
      queue = Promise.resolve()
    },
  }
}

/** 校验 origin 属于该平台白名单（防止拼出任意 URL）。 */
export function assertOjOrigin(platform: PluginPlatform, origin: string): string {
  let parsed: URL
  try {
    parsed = new URL(origin)
  } catch {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 站点地址不合法，已停止同步。")
  }
  if (!OJ_ORIGINS[platform].includes(parsed.origin)) {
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

export interface OjPageSourceOptions {
  platform: PluginPlatform
  /** 已登录的 OJ 账号（洛谷数字 UID / QOJ / AtCoder 用户名）。 */
  account: string
  origin: string
  fetchPage: OjPageFetcher
  /** 每页条数（默认按平台上限：洛谷 20、QOJ/AtCoder 100）。 */
  perPage?: number
  /** 重试退避用（单测/模拟注入即时实现；默认真 sleep）。 */
  retrySleep?: (milliseconds: number) => Promise<void>
}

/** 单页抓取的重试次数与退避基数（仅瞬时错误；风控/登录/账号不符不重试）。 */
export const PLUGIN_PAGE_FETCH_RETRIES = 3
export const PLUGIN_PAGE_RETRY_BASE_MS = 500

const defaultRetrySleep = (milliseconds: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, milliseconds))

/** 瞬时错误才重试：网络/超时（非 OjPageError）与「OJ 记录页暂时不可用」。 */
function isTransientFetchError(error: unknown): boolean {
  if (error instanceof OjPageError) return error.code === "PAGE_UNAVAILABLE"
  return true
}

/**
 * 创建 OJ 页面数据源（同步用）。
 *
 * 不再做「逐页扫完再上报」的串行预扫：remoteCount() 只读第 1 页，用页面自带 count
 * 估总页数；抓取移到主循环逐页进行，由 prefetch() 在上一页上报/限速等待期间预取下一页，
 * 因此任意时刻最多 1 个抓取在途（再加 1 个串行上报，在途 ≤2）。
 * 单页失败按 500/1000/2000ms 指数退避重试 3 次；页数超过平台上限抛 PAGE_LIMIT。
 */
export function createOjPageSource(options: OjPageSourceOptions): PluginPageSource {
  if (options.platform === "ATCODER") return createAtCoderOjPageSource(options)
  const platform = options.platform
  const perPage = options.perPage ?? PLUGIN_PER_PAGE_LIMITS[platform]
  const maxPages = OJ_MAX_PAGES[platform]
  const retrySleep = options.retrySleep ?? defaultRetrySleep
  const cache = new Map<number, OjRecordPage>()
  const pending = new Map<number, Promise<OjRecordPage>>()
  let generation = 0
  let totalRecords: number | null = null

  const fetchOnce = async (page: number): Promise<OjRecordPage> => {
    const requestedUrl = buildOjRecordUrl(platform, options.origin, options.account, page)
    const response = await options.fetchPage(requestedUrl)
    // Cloudflare 挑战常以 403/503 返回：先识别挑战页，避免被误报成登录失效或可重试的临时错误。
    if (platform === "QOJ" && isQojChallenge(response.text)) {
      throw new OjPageError(
        "CHALLENGE",
        "QOJ 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
      )
    }
    if (response.status === 401 || response.status === 403) {
      throw new OjPageError("LOGIN_REQUIRED", "OJ 登录态已失效，请重新登录后再同步。")
    }
    if (response.status === 404) {
      throw new OjPageError("PAGE_UNAVAILABLE", "OJ 记录页暂时不可用，请稍后重试。")
    }
    if (response.status < 200 || response.status >= 300) {
      throw new OjPageError(
        "PAGE_UNAVAILABLE",
        "OJ 记录页返回 HTTP " + response.status + "，请稍后重试。",
      )
    }
    return platform === "LUOGU"
      ? parseLuoguRecordPage(response.text, { expectedUid: options.account, page })
      : parseQojRecordPage(response.text, {
          expectedUsername: options.account,
          page,
          requestedUrl,
          finalUrl: response.url || requestedUrl,
        })
  }

  const fetchWithRetry = async (page: number): Promise<OjRecordPage> => {
    let retries = 0
    for (;;) {
      try {
        return await fetchOnce(page)
      } catch (error) {
        if (!isTransientFetchError(error) || retries >= PLUGIN_PAGE_FETCH_RETRIES) throw error
        retries += 1
        await retrySleep(PLUGIN_PAGE_RETRY_BASE_MS * 2 ** (retries - 1))
      }
    }
  }

  /** 取第 page 页：命中缓存直接返回；已有在途请求复用之；否则发起一次抓取并缓存。 */
  const load = (page: number): Promise<OjRecordPage> => {
    const cached = cache.get(page)
    if (cached) return Promise.resolve(cached)
    const inFlight = pending.get(page)
    if (inFlight) return inFlight
    const startedAt = generation
    const task = fetchWithRetry(page).then(
      (parsed) => {
        pending.delete(page)
        // reset()（restart 重扫）之后才返回的旧抓取结果直接丢弃，不写缓存。
        if (startedAt === generation) cache.set(page, parsed)
        return parsed
      },
      (error: unknown) => {
        pending.delete(page)
        throw error
      },
    )
    // 预取没有立即 await 的接收方：先挂一个空 catch，避免 unhandledRejection；
    // 错误仍会通过返回的同一个 promise 在 fetchPage 处照常抛出。
    void task.catch(() => {})
    pending.set(page, task)
    return task
  }

  return {
    platform,
    perPage,
    async remoteCount() {
      if (totalRecords !== null) return totalRecords
      // 只读第 1 页：洛谷页内自带 count（远端总数，权威）；QOJ 页面没有总数，
      // 单页可确定，多页时声明 0（未知）——估小会被服务端按 remote_count 提前判完成而截断数据。
      const first = await load(1)
      totalRecords =
        platform === "LUOGU" ? first.remoteCount : first.hasNext ? 0 : first.records.length
      return totalRecords
    },
    async fetchPage(page: number): Promise<PluginPageSlice> {
      const slice = await load(page)
      return { records: slice.records, hasNext: slice.hasNext }
    },
    prefetch(page: number) {
      // 在途抓取 ≤1：已有在途/已缓存就什么都不做（在途 1 抓取 + 1 上报 = 2）。
      if (pending.size > 0) return
      if (page < 1 || page > maxPages) return
      if (cache.has(page)) return
      void load(page).catch(() => {})
    },
    reset() {
      // restart 后内容已变：缓存与在途结果全部作废（代次 +1，旧结果返回时不再写缓存）。
      // 在途请求无法 abort，但它与随后的新抓取各占 1 个槽位，仍不超过「2 个在途请求」。
      generation += 1
      cache.clear()
      pending.clear()
    },
  }
}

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
