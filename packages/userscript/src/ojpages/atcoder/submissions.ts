// =============================================================================
// packages/userscript/src/ojpages/atcoder/submissions.ts — AtCoder 提交页解析
//
// 职责：解析单场 contest 的提交列表（表头/行、提交者校验、判题/语言/时间、分页 has_next）。
// 不负责：跨场拼逻辑页与缓存（source.ts）、历史页参赛列表（profile.ts）、网络。
// 依赖：protocol 类型、html、OjPageError、atcoder/page、qoj/cells 的表格解析、submit-id。
// 约束：提交者必须等于授权账号；缺字段/非法时间/结构变化抛 LAYOUT_CHANGED；
//       URL 校验 origin/路径/页码/f.User；不读代码内容。
// =============================================================================
import type { PluginSyncRecord, PluginVerdict } from "../../protocol"
import { htmlText, safeDecodeUriComponent, sameQojUsername } from "../html"
import { OjPageError } from "../types"
import { parseQojCells, type QojCell } from "../qoj/cells"
import {
  atCoderAnchors,
  atCoderChallengeError,
  atCoderHasNextPage,
  atCoderLoginError,
  atCoderRows,
  atcoderTimeToIso,
  classifyAtCoderVerdict,
  decodeAtCoderSegment,
  isAtCoderChallenge,
  isAtCoderLoginPage,
  parseAtCoderHeader,
} from "./page"
import { atCoderFallbackSubmitId } from "./submit-id"

export interface AtCoderSubmissionsResult {
  records: PluginSyncRecord[]
  hasNext: boolean
}

export function assertAtCoderSubmissionUrl(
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

export function atCoderTimeFromCell(cellHtml: string): string | undefined {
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
