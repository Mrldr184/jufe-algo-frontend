/**
 * 粘贴题目链接的纯函数工具（Phase 2 / POST /api/core/problem/resolve）。
 *
 * - splitLines：按行拆分、trim、去空、去重（不做 20 行上限，调用方用 MAX_PASTE_LINES 截断）；
 * - toPasteRows：解析结果 → 预览行（默认勾选成功行）；
 * - dedupeRows：与任务里已有题目 / 本次重复行比对，标记 duplicate 并禁止勾选；
 * - errorCodeToMessage：后端 errorCode → 中文文案；
 * - parseLocalProblemLink：输入框 paste 时的本地粗判（只认单条 OJ 题目页链接），失败返回 null 不打断用户。
 */

import type { CoreProblemResolveItem } from "./api"

/** 单次解析最多行数（与后端契约 lines ≤20 一致） */
export const MAX_PASTE_LINES = 20

export type ResolvedItem = CoreProblemResolveItem

/** 预览表一行：在解析结果上补本地勾选/重复状态 */
export interface PasteRow extends ResolvedItem {
  /** 本地稳定 key（后端不使用） */
  key: string
  /** 是否勾选（默认成功行勾选；失败/重复行不可勾选） */
  selected: boolean
  /** 任务里是否已有同一道题（平台上/题号相同） */
  duplicate: boolean
}

/** 任务里已有的题目（结构类型，调用方传 TaskItemDraft 即可） */
export interface ExistingProblemItem {
  itemType?: string
  platform?: string
  problemKey?: string
}

/** 支持本地粗判的平台（与 TASK_PROBLEM_PLATFORMS 对齐；力扣不出现在指定题里） */
export type LocalProblemPlatform = "CodeForces" | "AtCoder" | "NowCoder" | "LuoGu" | "QOJ"

export interface LocalProblemLink {
  platform: LocalProblemPlatform
  problemKey: string
  problemUrl: string
}

/** 按行拆分粘贴内容：trim、去空行、保持顺序去重 */
export const splitLines = (input: string): string[] => {
  const seen = new Set<string>()
  const lines: string[] = []
  for (const raw of String(input || "").split(/\r?\n/)) {
    const line = raw.trim()
    if (!line || seen.has(line)) continue
    seen.add(line)
    lines.push(line)
  }
  return lines
}

/** 解析结果 → 预览行；成功行默认勾选，重复状态由 dedupeRows 标记 */
export const toPasteRows = (items: ResolvedItem[]): PasteRow[] =>
  (Array.isArray(items) ? items : []).map((item, index) => ({
    ...item,
    key: "paste-row-" + String(index + 1),
    selected: Boolean(item.ok),
    duplicate: false,
  }))

/** 题目身份 key：平台 + 题号（大小写/首尾空白不敏感） */
const problemIdentity = (platform: unknown, problemKey: unknown): string =>
  String(platform || "")
    .trim()
    .toLowerCase() +
  "\u0000" +
  String(problemKey || "")
    .trim()
    .toLowerCase()

/**
 * 标记重复行：与任务里已有题目重复、或本次解析结果内部重复。
 * 重复行保留展示但 selected=false（不可勾选）。
 */
export const dedupeRows = (
  rows: PasteRow[],
  existingItems: ExistingProblemItem[] = [],
): PasteRow[] => {
  const seen = new Set<string>()
  for (const item of Array.isArray(existingItems) ? existingItems : []) {
    if (item?.itemType && item.itemType !== "problem") continue
    const platform = String(item?.platform || "").trim()
    const problemKey = String(item?.problemKey || "").trim()
    if (platform && problemKey) seen.add(problemIdentity(platform, problemKey))
  }
  const result: PasteRow[] = []
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row.ok) {
      result.push({ ...row, selected: false })
      continue
    }
    const identity = problemIdentity(row.platform, row.problemKey)
    const duplicate = seen.has(identity)
    if (!duplicate) seen.add(identity)
    result.push({ ...row, duplicate, selected: duplicate ? false : row.selected })
  }
  return result
}

/** 后端 errorCode → 中文文案；未知错误码返回空串，由调用方回退 errorMessage */
export const errorCodeToMessage = (code: string): string => {
  const normalized = String(code || "")
    .trim()
    .toUpperCase()
  switch (normalized) {
    case "LINK_EMPTY":
      return "链接为空"
    case "LINK_INVALID":
    case "LINK_NOT_URL":
      return "不是有效的链接"
    case "LINK_NOT_OJ":
      return "不是支持的 OJ 链接（CodeForces / 洛谷 / QOJ / 牛客 / AtCoder）"
    case "LINK_NOT_PROBLEM":
      return "链接不是题目页，请复制题目地址"
    case "LINK_AMBIGUOUS":
      return "链接匹配到多道题，请手动填写平台与题号"
    case "RATE_LIMITED":
      return "解析太频繁，请稍后再试"
    case "METADATA_UNAVAILABLE":
      return "题目信息暂不可用，可手动补充题名"
    case "PLATFORM_UNSUPPORTED":
      return "该平台暂不支持指定题，请改用刷题量"
    default:
      return ""
  }
}

/** 预览行的失败文案：优先 errorCode 映射，其次后端 errorMessage，最后兜底 */
export const pasteRowErrorText = (row: Pick<PasteRow, "errorCode" | "errorMessage">): string =>
  errorCodeToMessage(row.errorCode) || String(row.errorMessage || "").trim() || "解析失败"

const LUOGU_LINK =
  /^https?:\/\/(?:www\.)?luogu\.com\.cn\/problem\/([A-Za-z]{0,4}\d+[A-Za-z0-9_]*)\/?(?:[?#].*)?$/i
const CODEFORCES_PROBLEM_LINK =
  /^https?:\/\/(?:www\.)?codeforces\.com\/(?:problemset\/problem|contest)\/(\d+)\/(?:problem\/)?([A-Za-z]\d*)\/?(?:[?#].*)?$/i
const ATCODER_TASK_LINK =
  /^https?:\/\/atcoder\.jp\/contests\/([A-Za-z0-9]+)\/tasks\/([A-Za-z0-9_]+)\/?(?:[?#].*)?$/i
const NOWCODER_PROBLEM_LINK =
  /^https?:\/\/(?:www\.|ac\.)?nowcoder\.com\/acm\/problem\/(\d+)\/?(?:[?#].*)?$/i
const QOJ_PROBLEM_LINK = /^https?:\/\/qoj\.ac\/problem\/(\d+)\/?(?:[?#].*)?$/i

/**
 * 本地粗判单条题目链接（input 必须是单独一条 URL，含空白视为不是单条）。
 * 命中返回平台 / 题号 / 原链接；未命中返回 null（调用方静默放行默认粘贴行为）。
 */
export const parseLocalProblemLink = (input: string): LocalProblemLink | null => {
  const text = String(input || "").trim()
  if (!text || /\s/.test(text)) return null
  const luogu = text.match(LUOGU_LINK)
  if (luogu?.[1]) {
    return { platform: "LuoGu", problemKey: luogu[1], problemUrl: text }
  }
  const codeforces = text.match(CODEFORCES_PROBLEM_LINK)
  if (codeforces?.[1] && codeforces[2]) {
    return {
      platform: "CodeForces",
      problemKey: codeforces[1] + codeforces[2].toUpperCase(),
      problemUrl: text,
    }
  }
  const atcoder = text.match(ATCODER_TASK_LINK)
  if (atcoder?.[2]) {
    return { platform: "AtCoder", problemKey: atcoder[2], problemUrl: text }
  }
  const nowcoder = text.match(NOWCODER_PROBLEM_LINK)
  if (nowcoder?.[1]) {
    return { platform: "NowCoder", problemKey: nowcoder[1], problemUrl: text }
  }
  const qoj = text.match(QOJ_PROBLEM_LINK)
  if (qoj?.[1]) {
    return { platform: "QOJ", problemKey: qoj[1], problemUrl: text }
  }
  return null
}
