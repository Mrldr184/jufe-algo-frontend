// =============================================================================
// packages/userscript/src/ojpages/qoj/fields.ts — QOJ 记录字段提取与 URL 校验
//
// 职责：从行内提取题号、提交号、判题/部分分、语言、时间，并校验请求/最终 URL 属于白名单。
// 不负责：表格结构解析（cells.ts）、整页记录组装（record.ts）、网络。
// 依赖：html 工具、OjPageError、qoj/page、cells。
// 约束：只认 /problem/{id}、/submission/{id} 等固定路径；非法/跨站/错页/账号不符抛错；
//       判题无法识别时记 UNKNOWN 不猜测。
// =============================================================================
import { decodeHtmlEntities, htmlText, sameQojUsername } from "../html"
import { OjPageError } from "../types"
import { qojTimeToIso } from "./page"
import { isQojLanguageText, looksLikeQojMetric, type QojCell, type QojHeaderMap } from "./cells"

export function extractQojProblem(rowHtml: string): { pid: string; label: string } {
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

export function extractQojScoreText(rowHtml: string): string | undefined {
  const match =
    /<([a-zA-Z][a-zA-Z0-9-]*)\b[^>]*\bclass\s*=\s*["'][^"']*\buoj-score\b[^"']*["'][^>]*>([\s\S]*?)<\/\1\s*>/i.exec(
      rowHtml,
    )
  if (!match) return undefined
  return htmlText(match[2] ?? "")
}

export function extractQojTimeFromCell(cellHtml: string): string | undefined {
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

export function extractQojSubmittedAt(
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

export function extractQojLanguage(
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

export function assertQojRecordUrl(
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
