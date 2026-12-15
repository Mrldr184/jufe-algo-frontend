/**
 * 任务项粘贴解析（《任务》/10）。
 *
 * 契约事实（components/task.yaml / ProblemResolveItem）：
 * - 请求 urls 最多 50，但业务口径限制 **一次 ≤20 行**；
 * - 成功行返回 recognized=true + platform/problem_key/problem_name/url；
 * - 失败行只有 recognized=false，**没有 error_code 字段**。
 * 因此错误码在客户端按优先级归类（纯展示用途，不回传后端）：
 *   LINK_EMPTY / LINK_NOT_URL / LINK_NOT_OJ / LINK_NOT_PROBLEM /
 *   LINK_UNSUPPORTED_PLATFORM / PROBLEM_NOT_FOUND / METADATA_UNAVAILABLE。
 * 归类只做 URL 文法判断（不 fetch、不写库），与后端解析口径保持一致：
 * 只接受 http/https；host 小写；力扣只认 leetcode.cn，leetcode.com 明确拒绝。
 */
import type { ProblemResolveItem, ProblemResolveResponse, TaskItemInput } from "./api"
import { TASK_LIMITS, isTaskProblemPlatform } from "./constants"

export type TaskPasteErrorCode =
  | "LINK_EMPTY"
  | "LINK_NOT_URL"
  | "LINK_NOT_OJ"
  | "LINK_NOT_PROBLEM"
  | "LINK_UNSUPPORTED_PLATFORM"
  | "LINK_AMBIGUOUS"
  | "PROBLEM_NOT_FOUND"
  | "METADATA_UNAVAILABLE"

export interface TaskPasteRow {
  /** 原始输入（去首尾空白） */
  input: string
  /** 解析是否成功（力扣识别成功也算 true，但 addable=false） */
  ok: boolean
  /** 能否一键加入 PROBLEM 题项 */
  addable: boolean
  /** 成功为空串；失败为客户端归类错误码 */
  code: TaskPasteErrorCode | ""
  /** 展示文案（成功=平台+key，失败=错误说明） */
  message: string
  platform: string | null
  problemKey: string | null
  problemName: string | null
  problemUrl: string | null
}

export interface PasteSplitResult {
  /** 非空行（去首尾空白） */
  lines: string[]
  /** 超出上限的行数（>0 表示本次不应发请求） */
  overflow: number
  total: number
}

/** 按行拆分粘贴文本：忽略空行，上限 20 行；超限不静默截断，返回 overflow 让 UI 拦截 */
export const splitPasteLines = (
  text: string,
  limit: number = TASK_LIMITS.pasteLines,
): PasteSplitResult => {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
  const total = lines.length
  if (total > limit) return { lines: lines.slice(0, limit), overflow: total - limit, total }
  return { lines, overflow: 0, total }
}

const HOST_LABELS: Record<string, string> = {
  CODEFORCES: "CodeForces",
  ATCODER: "AtCoder",
  NOWCODER: "牛客",
  LUOGU: "洛谷",
  QOJ: "QOJ",
}

const failure = (code: TaskPasteErrorCode, message: string) => ({ code, message })

/** 从题目页 URL 文法判断「这是哪个平台的题目页」；非题目页返回 null */
const detectProblemPage = (url: URL): { platform: string; problemKeyHint: string } | null => {
  const host = url.hostname.toLowerCase()
  const path = url.pathname.replace(/\/+$/, "")

  if (host === "codeforces.com" || /\.codeforces\.com$/.test(host)) {
    const matched = /^\/problemset\/problem\/([0-9]+)\/([A-Za-z0-9]+)$/.exec(path)
    if (matched)
      return { platform: "CODEFORCES", problemKeyHint: (matched[1] ?? "") + (matched[2] ?? "") }
    const contest = /^\/contest\/([0-9]+)\/problem\/([A-Za-z0-9]+)$/.exec(path)
    if (contest)
      return { platform: "CODEFORCES", problemKeyHint: (contest[1] ?? "") + (contest[2] ?? "") }
    const gym = /^\/gym\/([0-9]+)\/problem\/([A-Za-z0-9]+)$/.exec(path)
    if (gym) return { platform: "CODEFORCES", problemKeyHint: (gym[1] ?? "") + (gym[2] ?? "") }
    return null
  }
  if (host === "atcoder.jp") {
    const matched = /^\/contests\/([^/]+)\/tasks\/([^/]+)$/.exec(path)
    if (matched) return { platform: "ATCODER", problemKeyHint: matched[2] ?? "" }
    return null
  }
  if (host === "ac.nowcoder.com" || host === "www.nowcoder.com" || host === "nowcoder.com") {
    const matched = /^\/acm\/problem\/([0-9]+)$/.exec(path)
    if (matched) return { platform: "NOWCODER", problemKeyHint: matched[1] ?? "" }
    return null
  }
  if (host === "luogu.com.cn" || host === "www.luogu.com.cn") {
    const matched = /^\/problem\/([A-Za-z0-9_-]{1,64})$/.exec(path)
    if (matched) return { platform: "LUOGU", problemKeyHint: matched[1] ?? "" }
    return null
  }
  if (host === "qoj.ac") {
    const matched = /^\/problem\/([0-9]+)$/.exec(path)
    if (matched) return { platform: "QOJ", problemKeyHint: matched[1] ?? "" }
    return null
  }
  if (host === "leetcode.cn") {
    const matched = /^\/problems\/([^/]+)$/.exec(path)
    if (matched) return { platform: "LEETCODE", problemKeyHint: matched[1] ?? "" }
    return null
  }
  return null
}

const isKnownOjHost = (host: string): boolean =>
  host === "codeforces.com" ||
  /\.codeforces\.com$/.test(host) ||
  host === "atcoder.jp" ||
  host === "ac.nowcoder.com" ||
  host === "www.nowcoder.com" ||
  host === "nowcoder.com" ||
  host === "luogu.com.cn" ||
  host === "www.luogu.com.cn" ||
  host === "qoj.ac" ||
  host === "leetcode.cn" ||
  host === "leetcode.com"

/**
 * recognized=false 时的客户端错误码归类（展示用）。
 * 无法识别的普通文本给 LINK_NOT_URL；识别到 OJ host 但路径不是题目页给 LINK_NOT_PROBLEM。
 */
export const classifyResolveFailure = (
  input: string,
): { code: TaskPasteErrorCode; message: string } => {
  const text = String(input || "").trim()
  if (!text) return failure("LINK_EMPTY", "空行已跳过")

  let url: URL
  try {
    url = new URL(text)
  } catch {
    return failure("LINK_NOT_URL", "不是链接（只接受题目页 URL）")
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return failure("LINK_NOT_URL", "不是 http/https 链接")
  }
  const host = url.hostname.toLowerCase()
  if (!isKnownOjHost(host)) return failure("LINK_NOT_OJ", "不是支持的 OJ 域名")

  if (host === "leetcode.com") {
    return failure("LINK_UNSUPPORTED_PLATFORM", "力扣只支持 leetcode.cn，且力扣不能指定题")
  }
  const detected = detectProblemPage(url)
  if (!detected) {
    return failure("LINK_NOT_PROBLEM", "不是题目页链接（题单/比赛/记录页均不支持）")
  }
  if (detected.platform === "LEETCODE") {
    return failure("LINK_UNSUPPORTED_PLATFORM", "力扣不能作为指定题（可改用计题数或人工题）")
  }
  return failure("PROBLEM_NOT_FOUND", "题目页链接未解析成功（题目可能不存在或链接不完整）")
}

/** 根据解析响应构造逐行结果；response 与 inputs 顺序一致 */
export const buildPasteRows = (
  inputs: string[],
  response: ProblemResolveResponse | null,
): TaskPasteRow[] => {
  const items = response?.items ?? []
  return inputs.map((input, index) => {
    const item: ProblemResolveItem | undefined = items[index]
    if (!item || !item.recognized) {
      const classified = classifyResolveFailure(input)
      return {
        input,
        ok: false,
        addable: false,
        code: classified.code,
        message: classified.message,
        platform: null,
        problemKey: null,
        problemName: null,
        problemUrl: null,
      }
    }

    const platform = item.platform ?? null
    const problemKey = item.problem_key ?? null
    const problemName = item.problem_name ?? null
    const problemUrl = item.url ?? null
    const label = platform ? (HOST_LABELS[platform] ?? platform) : "OJ"

    if (!platform || !problemKey) {
      return {
        input,
        ok: false,
        addable: false,
        code: "METADATA_UNAVAILABLE",
        message: "已识别但缺少平台/题号，可手动填写",
        platform,
        problemKey,
        problemName,
        problemUrl,
      }
    }

    if (!isTaskProblemPlatform(platform)) {
      return {
        input,
        ok: true,
        addable: false,
        code: "LINK_UNSUPPORTED_PLATFORM",
        message: label + " 不能作为指定题（可改用计题数或人工题）",
        platform,
        problemKey,
        problemName,
        problemUrl,
      }
    }

    return {
      input,
      ok: true,
      addable: true,
      code: "",
      message: label + " " + problemKey + (problemName ? " " + problemName : ""),
      platform,
      problemKey,
      problemName,
      problemUrl,
    }
  })
}

/** 可加入行 → PROBLEM 入参 */
export const pasteRowToItemInput = (row: TaskPasteRow): TaskItemInput | null => {
  if (!row.addable || !row.platform || !row.problemKey) return null
  return {
    type: "PROBLEM",
    platform: row.platform as TaskItemInput["platform"],
    problem_key: row.problemKey,
    ...(row.problemName ? { problem_name: row.problemName } : {}),
    ...(row.problemUrl ? { problem_url: row.problemUrl } : {}),
  }
}

/** 题目项去重 key（平台 + 题号） */
export const problemItemKey = (item: {
  platform?: string | null
  problem_key?: string | null
}): string => String(item.platform || "") + ":" + String(item.problem_key || "")

/** 合并粘贴结果到已有题项：同平台同题号跳过；返回新增后的数组与跳过数 */
export const mergePastedItems = <
  T extends { platform?: string | null; problem_key?: string | null },
>(
  existing: T[],
  incoming: T[],
): { items: T[]; skipped: number } => {
  const seen = new Set<string>(existing.map((item) => problemItemKey(item)))
  const items = [...existing]
  let skipped = 0
  for (const item of incoming) {
    const key = problemItemKey(item)
    if (seen.has(key)) {
      skipped += 1
      continue
    }
    seen.add(key)
    items.push(item)
  }
  return { items, skipped }
}
