// =============================================================================
// packages/userscript/src/ojpages/atcoder/page.ts — AtCoder 页面级判定与值转换
//
// 职责：AtCoder 风控挑战/登录页判定、URL 段解码、JST 时间 → UTC ISO、判题/分页辅助。
// 不负责：提交记录页解析（submissions.ts）、历史页解析（profile.ts）、账号发现（discover.ts）。
// 依赖：protocol 判题类型、html 工具、OjPageError。
// 约束：登录页/挑战页识别不靠正文任意 /login 链接；时间支持 YYYY-MM-DD HH:mm:ss+0900 与
//       <time datetime>；无法识别时返回 undefined 由调用方决定报错。
// =============================================================================
import type { PluginVerdict } from "../../protocol"
import { decodeHtmlEntities, htmlText, safeDecodeUriComponent } from "../html"
import { OjPageError } from "../types"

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

export function atCoderLoginError(): OjPageError {
  return new OjPageError("LOGIN_REQUIRED", "请先在 AtCoder 登录后再同步。")
}

export function atCoderChallengeError(): OjPageError {
  return new OjPageError(
    "CHALLENGE",
    "AtCoder 触发了人机验证：请先在浏览器里手动完成验证，再点重试（不会自动重试）。",
  )
}

export function decodeAtCoderSegment(raw: string): string {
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

export const ATCODER_VERDICT_WORDS: Readonly<Record<string, PluginVerdict>> = {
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

export function classifyAtCoderVerdict(value: string): {
  verdict: PluginVerdict
  recognized: boolean
} {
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

export interface AtCoderHeaderMap {
  time?: number
  task?: number
  user?: number
  language?: number
  verdict?: number
}

export function parseAtCoderHeader(html: string): AtCoderHeaderMap {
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

export function atCoderAnchors(html: string): Array<{ attrs: string; href: string; text: string }> {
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

export function atCoderRows(html: string): string[] {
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

export function atCoderHasNextPage(html: string, page: number): boolean {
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
