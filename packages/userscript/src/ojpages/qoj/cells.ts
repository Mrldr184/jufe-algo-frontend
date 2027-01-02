// =============================================================================
// packages/userscript/src/ojpages/qoj/cells.ts — QOJ 表格行/单元格语义解析
//
// 职责：容错解析表格行、表头映射、单元格文本/链接与用户名提取、空行/非数据行判定。
// 不负责：判题/时间/语言字段含义（fields.ts / page.ts）、整页校验（record.ts）。
// 依赖：html 工具、qoj/page。
// 约束：按语义锚点而非固定列号解析，兼容新旧模板与缺失 tbody；不执行脚本、不依赖 DOM。
// =============================================================================
import { decodeHtmlEntities, htmlText } from "../html"
import {
  decodeQojDisplayUsername,
  decodeQojLinkUsername,
  qojTimeToIso,
  qojUsernameElementText,
} from "./page"

export interface QojCell {
  attrs: string
  html: string
  text: string
}

export interface QojRow {
  rowHtml: string
  cells: QojCell[]
}

export interface QojHeaderMap {
  language?: number
  time?: number
  verdict?: number
  score?: number
}

export function parseQojCells(rowHtml: string): QojCell[] {
  return [...rowHtml.matchAll(/<td\b([^>]*)>([\s\S]*?)<\/td\s*>/gi)].map((match) => {
    const html = match[2] ?? ""
    return { attrs: match[1] ?? "", html, text: htmlText(html) }
  })
}

export function parseQojHeader(html: string): QojHeaderMap {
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

export function isQojEmptyRow(row: QojRow): boolean {
  if (row.cells.length !== 1) return false
  const cell = row.cells[0]!
  if (!/\bcolspan\s*=/i.test(cell.attrs)) return false
  const text = cell.text.trim().toLowerCase()
  return text === "" || text === "none" || text === "无"
}

/** 行内出现任意提交数据锚点即按数据行处理，不能因为缺字段就静默丢弃。 */
export function hasQojDataAnchor(rowHtml: string): boolean {
  return /\/submission\/\d+|\/user\/profile\/|\/problem\/\d+|\buoj-username\b|\buoj-score\b|<time\b/i.test(
    rowHtml,
  )
}

/** 只跳过明确的表头、空行（colspan / 全空单元格）与分页行。 */
export function isQojNonDataRow(row: QojRow): boolean {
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

export const QOJ_LANGUAGE_TOKENS = [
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
export function isQojLanguageText(value: string): boolean {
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

export function looksLikeQojMetric(text: string): boolean {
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

export function qojUsernameFromCell(cell: QojCell): string | undefined {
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
