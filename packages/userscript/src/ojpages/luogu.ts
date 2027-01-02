// =============================================================================
// packages/userscript/src/ojpages/luogu.ts — 洛谷页面解析（账号 / 状态 / 记录页）
//
// 职责：解析 _feInjection 取当前登录 UID 与记录列表；状态码 → verdict；记录页 → 统一记录。
// 不负责：网络请求、分页缓存、重试（source.ts 负责）、语言名映射（luoguLanguages.ts）。
// 依赖：protocol 的记录/判题类型、luoguLanguages、OjPageError。
// 约束：账号必须匹配当前登录 UID（正整数）；未登录/他人页/结构变化/重复提交号直接抛错；
//       语言只经 luoguLanguages 映射，未知 ID 回落 Others；不读代码内容。
// =============================================================================
import type { PluginSyncRecord, PluginVerdict } from "../protocol"
import { luoguLanguageName } from "../luoguLanguages"
import {
  OjPageError,
  asRecord,
  nonNegativeInteger,
  numericUid,
  positiveInteger,
  type OjRecordPage,
} from "./types"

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
export function currentPageLuoguUid(html: string | undefined): string | undefined {
  if (!html) return undefined
  try {
    return parseLuoguCurrentUid(html)
  } catch {
    return undefined
  }
}

/** 洛谷上下文显式「需要登录」标记（GoAlgo isLoginContext 同款）。 */
export function isLuoguLoginContext(context: Record<string, unknown>): boolean {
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
