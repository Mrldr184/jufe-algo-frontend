// =============================================================================
// packages/userscript/src/ojpages/qoj/record.ts — QOJ 提交记录页解析
//
// 职责：解析 /submissions 页面为新旧模板兼容的统一记录页（账号校验、空页、记录列表、has_next）。
// 不负责：抓取/重试/缓存（source.ts）、当前账号发现（discover.ts）、判题字段细节（fields.ts）。
// 依赖：protocol 类型、html、OjPageError、qoj/page、qoj/cells、qoj/fields。
// 约束：必须校验当前登录账号与预期一致；首屏空表/单格 None 返回空页，其它页结构异常抛错；
//       行顺序即页面顺序，不读代码内容。
// =============================================================================
import type { PluginSyncRecord, PluginVerdict } from "../../protocol"
import { htmlText, sameQojUsername } from "../html"
import { OjPageError, type OjRecordPage } from "../types"
import { isQojChallenge, qojVerdictFromText } from "./page"
import {
  isQojEmptyRow,
  isQojNonDataRow,
  parseQojCells,
  parseQojHeader,
  qojUsernameFromCell,
  type QojRow,
} from "./cells"
import {
  assertQojRecordUrl,
  extractQojLanguage,
  extractQojProblem,
  extractQojScoreText,
  extractQojSubmittedAt,
} from "./fields"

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
