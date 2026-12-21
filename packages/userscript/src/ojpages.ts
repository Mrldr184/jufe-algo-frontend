// =============================================================================
// packages/userscript/src/ojpages.ts — 洛谷 / QOJ 提交页面抓取（行为对照 public 旧脚本 oracle）
//
// 只做两件事：
//   1. 从当前登录页解析「当前 OJ 账号」（洛谷数字 UID / QOJ 用户名）；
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
}

/** 单平台页数上限（《数据从哪里来》：洛谷 500、QOJ 200）。 */
export const OJ_MAX_PAGES: Readonly<Record<PluginPlatform, number>> = {
  LUOGU: 500,
  QOJ: 200,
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

function isQojDataRow(row: QojRow): boolean {
  if (row.cells.length === 0) return false
  if (/\/submission\/\d+/i.test(row.rowHtml)) return true
  return /^#?[1-9]\d*$/.test((row.cells[0]?.text ?? "").replace(/\s+/g, ""))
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
  const dataRows = rows.filter((row) => isQojDataRow(row))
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
    if (!sameQojUsername(submitter, options.expectedUsername)) {
      throw new OjPageError(
        "ACCOUNT_MISMATCH",
        "当前 QOJ 账号与同步账号不一致，已停止同步（不会写入数据）。",
      )
    }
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
  return base + "/submissions?page=" + String(page) + "&submitter=" + encodeURIComponent(account)
}

export interface OjPageSourceOptions {
  platform: PluginPlatform
  /** 已登录的 OJ 账号（洛谷数字 UID / QOJ 用户名）。 */
  account: string
  origin: string
  fetchPage: OjPageFetcher
  /** 每页条数（默认按平台上限：洛谷 20、QOJ 100）。 */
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
 * 发现当前登录的 OJ 账号（洛谷 UID / QOJ 用户名）。
 *
 * 只请求平台首页/提交页（不传用户输入）；风控挑战/未登录都抛明确错误。
 */
export async function discoverOjAccount(input: {
  platform: PluginPlatform
  origin: string
  fetchPage: OjPageFetcher
  /** 当前页面 HTML（洛谷优先从这里解析登录 UID，避免 fetch 首页拿不到登录态）。 */
  currentPageHtml?: string
  /** 当前页面 Cookie（洛谷 `_uid` 兜底）。 */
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
  const response = await input.fetchPage(base + "/submissions")
  if (response.status < 200 || response.status >= 300) {
    throw new OjPageError("PAGE_UNAVAILABLE", "OJ 页面暂时无法访问，请稍后重试。")
  }
  return parseQojCurrentUsername(response.text)
}
