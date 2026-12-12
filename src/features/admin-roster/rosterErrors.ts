/**
 * 把后端 422 的 detail 文本拆成「行号 + 原因」，供导入失败区按行渲染。
 *
 * 后端（internal/org/internal/domain/roster.go、app/roster.go）现在只返回一条字符串，实际形态有三种：
 * - 文件名 + 行号：`文件 <文件名>：第 <行> 行：<原因>`，或文件名已在原因里时 `<文件名> 第 <行> 行：<原因>`
 * - 重复学号：`…名单存在重复学号，整批拒绝：学号 A（第 3 行与第 7 行重复）；学号 B（…）`
 * - 整份问题（超行数 / 表头缺失）：没有行号，原样保留成一条
 *
 * 这里只做拆分与去前缀，不猜字段、不改写原因：定位不到行号时整体退化成一条，
 * 界面照原样展示（raw 永远保留，供复制与展开）。后端将来改结构化错误时只改本文件。
 */

export interface RosterRowIssue {
  /** 1-based 数据行号；整份级问题（超行数、表头缺失）为 null */
  row: number | null
  /** 这一条的可读原因（已去掉「第 N 行：」这类前缀） */
  message: string
}

export interface RosterImportFailure {
  /** 问题条数 */
  count: number
  /** 逐条问题 */
  issues: RosterRowIssue[]
  /** 是否至少有一条能定位到行号（界面据此决定按行渲染还是整段展示） */
  hasRows: boolean
  /** 后端原始 detail（一字不改） */
  raw: string
}

/** `文件 roster.xlsx：` 前缀（文件名可含空格与中文） */
const FILE_PREFIX = /^文件\s*.*?\s*[：:]\s*/

/** 整批重复学号的固定引导语（去掉后每条只剩「学号 X（第 a 行与第 b 行重复）」） */
const BATCH_PREFIX = /^名单存在重复学号[，,]\s*整批拒绝[：:]\s*/

/** `第 3 行：` —— 带冒号的行前缀才视为「本行原因」 */
const ROW_WITH_COLON = /第\s*(\d+)\s*行\s*[：:]\s*/

/** `第 3 行` —— 只在原因内部出现（重复学号的「第 3 行与第 7 行重复」） */
const ROW_ANY = /第\s*(\d+)\s*行/

const isBlank = (value: string): boolean => value.trim().length === 0

const clean = (value: string): string =>
  value.replace(FILE_PREFIX, "").replace(BATCH_PREFIX, "").trim()

/** 解析一段文本：优先「第 N 行：原因」，退化到「段内出现第 N 行」 */
const toIssue = (text: string): RosterRowIssue => {
  const body = clean(text)
  const withColon = ROW_WITH_COLON.exec(body)
  if (withColon) {
    const message = body.slice(withColon.index + withColon[0].length).trim()
    if (message) return { row: Number(withColon[1]), message }
  }
  const anywhere = ROW_ANY.exec(body)
  return { row: anywhere ? Number(anywhere[1]) : null, message: body }
}

/**
 * 多段拆分：只有「≥2 段且至少两段各自带行号」才拆（重复学号是这种形态）；
 * 否则整段当一条 —— 单条原因的正文里本来就可能出现分号。
 */
const splitIssues = (body: string): RosterRowIssue[] => {
  const segments = body
    .split(/[；;]/)
    .map((item) => item.trim())
    .filter((item) => !isBlank(item))
  const withRows = segments.filter((segment) => ROW_ANY.test(segment))
  if (segments.length > 1 && withRows.length > 1) return segments.map(toIssue)
  return [toIssue(body)]
}

/** 解析导入失败的 detail；空串返回 count=0 的空结果（调用方不必特判） */
export const parseRosterFailure = (detail: string | undefined): RosterImportFailure => {
  const raw = (detail ?? "").trim()
  if (isBlank(raw)) return { count: 0, issues: [], hasRows: false, raw: "" }
  const issues = splitIssues(raw)
  return {
    count: issues.length,
    issues,
    hasRows: issues.some((issue) => issue.row !== null),
    raw,
  }
}
