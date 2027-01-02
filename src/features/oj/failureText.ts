/**
 * 同步失败原因 → 人话（唯一文案表：行、详情、作业表共用）。
 *
 * 后端 error_code / 插件完成原因都是稳定机器码：已知码查表；未知码但有人话 message 时保留人话；
 * 只有未知机器码时明确带上错误码，供排障。不把 HTTP 状态码或「轮询 / 自动重试」这类机制说明带给用户。
 */

const SYNC_FAILURE_CODE_TEXT: Record<string, string> = {
  page_limit: "同步数据量超过单次上限，已保留已上传的数据；请稍后重试或联系管理员。",
  record_limit: "同步数据量超过单次上限，已保留已上传的数据；请稍后重试或联系管理员。",
  restart_exceeded: "页面变化过于频繁，本轮同步已停止；请稍后重试，或在插件面板点「同步」重试。",
  expired: "上次同步未完成（离开页面或会话超时），不影响授权。",
  abandoned: "上次同步未完成（离开页面或会话超时），不影响授权。",
  revoked: "授权已撤销，同步已停止；已同步的数据仍保留。",
  FETCHER_UNAVAILABLE: "该平台暂不支持自动同步，请用浏览器插件同步。",
  SYNC_MODE_PLUGIN: "该平台需要浏览器插件同步。",
  ACCOUNT_UNBOUND: "同步期间账号已解绑。",
  BINDING_CHANGED: "同步期间账号已换绑，已保留旧数据。",
  SYNC_JOB_STATE_CHANGED: "作业状态已变化，本轮结果未采用。",
  FETCH_TIMEOUT: "连接平台超时，请稍后重试。",
  FETCH_FORBIDDEN: "平台拒绝访问，请稍后在平台网页登录后重试。",
  FETCH_RATE_LIMITED: "平台限流，请稍后重试。",
  FETCH_HANDLE_NOT_FOUND: "平台账号不存在或已改名，请检查绑定的用户名。",
  FETCH_HANDLE_INVALID: "绑定的用户名格式无效，请换绑正确的用户名。",
  FETCH_DATA_UNAVAILABLE: "平台暂时没有返回可用数据，请稍后重试。",
  FETCH_NETWORK: "网络连接失败，请稍后重试。",
  SOURCE_STALE: "上游数据源已停更，该平台暂停同步。",
  FETCH_PARSE_FAILED: "平台页面解析失败，已保留旧数据，请稍后重试。",
  FETCH_FAILED: "抓取失败，已保留旧数据，请稍后重试。",
  SYNC_JOB_EXPIRED: "同步作业超时未完成，请重新触发。",
}

/** 失败原因里不该出现的机制口径（含 HTTP 码） */
const FAILURE_MECHANISM_RE =
  /自动重试|自动刷新|轮询|页面不可见|HTTP|状态码|status(?:\s*code)?|\b[45]\d{2}\b/i

/** 纯机器码（如插件同步的 completion_reason），不直接展示给用户 */
const MACHINE_CODE_RE = /^[A-Za-z][A-Za-z0-9_]*$/

const GENERIC_FAILURE_TEXT = "同步失败，请稍后重试。"

const failureCodeText = (code: string): string => {
  const key = code.toLowerCase()
  for (const [candidate, text] of Object.entries(SYNC_FAILURE_CODE_TEXT)) {
    if (candidate.toLowerCase() === key) return text
  }
  return ""
}

/** 单段失败原因文本归一：已知码/纯文案 → 人话；空值返回空串。 */
export const syncFailureText = (raw?: string | null): string => {
  const text = typeof raw === "string" ? raw.trim() : ""
  if (!text) return ""
  const mapped = failureCodeText(text)
  if (mapped) return mapped
  if (MACHINE_CODE_RE.test(text)) return `同步失败（未知错误码 ${text}），请稍后重试。`
  const kept = text
    .split(/[，,；;。]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !FAILURE_MECHANISM_RE.test(part))
  if (!kept.length) return GENERIC_FAILURE_TEXT
  return kept.join("，") + "。"
}

/** 作业失败原因：中文说明与可对照日志的原始机器码分开保留，两者都不丢 */
export interface SyncFailureReason {
  /** 中文原因；未知机器码且无 error_message 时也明确带上错误码 */
  text: string
  /** 原始 error_code（机器码）；没有则为空串 */
  code: string
}

/**
 * 解析作业 / 平台行的 error_code + error_message：
 * - 已知稳定码 → 字典中文；error_message 无额外信息时优先字典，避免把机制说明带给用户；
 * - 未知码有中文 error_message → 保留人话，同时把未知码放在 code 里供排障；
 * - 只有未知码 → 中文明确写「未知错误码 CODE」，code 仍保留。
 */
export const syncFailureReason = (
  errorCode?: string | null,
  errorMessage?: string | null,
): SyncFailureReason => {
  const code = typeof errorCode === "string" ? errorCode.trim() : ""
  const message = typeof errorMessage === "string" ? errorMessage.trim() : ""
  if (!code && !message) return { text: "", code: "" }
  const mapped = code ? failureCodeText(code) : ""
  if (mapped) return { text: mapped, code }
  const fromMessage = message ? syncFailureText(message) : ""
  if (fromMessage) return { text: fromMessage, code }
  if (code) return { text: `同步失败（未知错误码 ${code}），请稍后重试。`, code }
  return { text: "", code: "" }
}
