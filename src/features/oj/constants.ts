/**
 * OJ 绑定 / 插件授权的展示口径（唯一真相源，页面禁止再写一份）。
 *
 * 关键业务事实（《用户与登录》）：
 * - 洛谷 / QOJ / AtCoder **只能插件同步**（服务端不抓）；CF / 牛客 / 力扣 服务端可抓。
 * - 力扣仅支持中国站 leetcode.cn（国际站明确拒绝），且**只有生涯汇总，没有时间窗明细**。
 * - 教师角色不能绑定 OJ（接口 403），入口也不显示。
 */
import type { Platform, SyncStatus } from "./api"

export interface PlatformMeta {
  platform: Platform
  label: string
  /** 需要浏览器插件同步（服务端不抓） */
  needsPlugin: boolean
  /** service 端可抓（洛谷/QOJ/AtCoder 为 false） */
  serverSync: boolean
  /** 绑定输入框提示 / 平台限制说明 */
  note: string
  /** 输入框 placeholder */
  usernamePlaceholder: string
}

export const PLATFORM_META: PlatformMeta[] = [
  {
    platform: "CODEFORCES",
    label: "CodeForces",
    needsPlugin: false,
    serverSync: true,
    note: "填 CF handle（区分大小写）。绑定后自动同步公开提交。",
    usernamePlaceholder: "如 tourist",
  },
  {
    platform: "ATCODER",
    label: "AtCoder",
    needsPlugin: true,
    serverSync: false,
    note: "需安装浏览器插件，在 AtCoder 页面内完成同步；首次同步会校验当前登录账号与授权账号一致。",
    usernamePlaceholder: "AtCoder 用户名",
  },
  {
    platform: "NOWCODER",
    label: "牛客",
    needsPlugin: false,
    serverSync: true,
    note: "填牛客数字 ID（个人主页链接里的那串数字，不是昵称），也可以直接粘贴个人主页链接。绑定后自动同步。",
    usernamePlaceholder: "如 1234567 或主页链接",
  },
  {
    platform: "LEETCODE",
    label: "力扣",
    needsPlugin: false,
    serverSync: true,
    note: "仅支持中国站 leetcode.cn（国际站 leetcode.com 不支持）。只有生涯汇总，今日/本周与每日明细不含力扣。",
    usernamePlaceholder: "leetcode.cn 用户名",
  },
  {
    platform: "LUOGU",
    label: "洛谷",
    needsPlugin: true,
    serverSync: false,
    note: "需安装浏览器插件，在洛谷页面内完成同步。",
    usernamePlaceholder: "洛谷用户名或 UID",
  },
  {
    platform: "QOJ",
    label: "QOJ",
    needsPlugin: true,
    serverSync: false,
    note: "需安装浏览器插件并在 QOJ 页面内完成同步；首次同步会校验当前登录账号与授权账号一致。",
    usernamePlaceholder: "QOJ 用户名",
  },
]

export const platformMetaOf = (platform?: string | null): PlatformMeta | null => {
  const key = typeof platform === "string" ? platform.trim().toUpperCase() : ""
  return PLATFORM_META.find((item) => item.platform === key) ?? null
}

/** 同步状态 → 中文 */
export const SYNC_STATUS_TEXT: Record<string, string> = {
  IDLE: "空闲",
  QUEUED: "排队中",
  RUNNING: "同步中",
  SUCCEEDED: "同步成功",
  FAILED: "同步失败",
}

export const syncStatusText = (status?: string | null): string => {
  const key = typeof status === "string" ? status : ""
  return SYNC_STATUS_TEXT[key] ?? (key || "未知")
}

/** 同步状态 → 五态色类（.st 的 ok/wait/none/bad） */
export const syncStatusTone = (status?: string | null): "ok" | "wait" | "none" | "bad" => {
  switch (status) {
    case "SUCCEEDED":
      return "ok"
    case "QUEUED":
    case "RUNNING":
      return "wait"
    case "FAILED":
      return "bad"
    default:
      return "none"
  }
}

/** 是否需要继续轮询（QUEUED / RUNNING 才算进行中） */
export const isSyncing = (status?: SyncStatus | string | null): boolean =>
  status === "QUEUED" || status === "RUNNING"

export const SYNC_MODE_TEXT: Record<string, string> = {
  SERVER: "服务端抓取",
  PLUGIN: "插件同步",
}

export const syncModeText = (mode?: string | null): string => {
  const key = typeof mode === "string" ? mode : ""
  return SYNC_MODE_TEXT[key] ?? (key || "未知")
}

/** 插件授权状态 → 中文 */
export const AUTH_STATUS_TEXT: Record<string, string> = {
  PENDING: "待领取",
  ACTIVE: "已生效",
  REVOKED: "已撤销",
}

export const authStatusText = (status?: string | null): string => {
  const key = typeof status === "string" ? status : ""
  return AUTH_STATUS_TEXT[key] ?? (key || "未知")
}

export const authStatusTone = (status?: string | null): "ok" | "wait" | "none" | "bad" => {
  switch (status) {
    case "ACTIVE":
      return "ok"
    case "PENDING":
      return "wait"
    case "REVOKED":
      return "bad"
    default:
      return "none"
  }
}

/** 插件平台（与服务端 PluginPlatform 枚举一致） */
export const PLUGIN_PLATFORMS = ["LUOGU", "QOJ", "ATCODER"] as const

export const pluginPlatformLabel = (platform?: string | null): string => {
  const key = typeof platform === "string" ? platform.toUpperCase() : ""
  if (key === "LUOGU") return "洛谷"
  if (key === "QOJ") return "QOJ"
  if (key === "ATCODER") return "AtCoder"
  return key || "未知平台"
}

/** 插件平台展示名列表（界面文案统一引用，新增平台只改上面的映射） */
export const PLUGIN_PLATFORM_LIST_TEXT = PLUGIN_PLATFORMS.map((platform) =>
  pluginPlatformLabel(platform),
).join(" / ")

/**
 * 同步失败原因 → 人话。
 *
 * 后端 last_error 有两类：服务端抓取写固定中文提示；插件同步写完成原因机器码
 * （page_limit / record_limit / restart_exceeded / expired）。作业 error_code 也是机器码。
 * 统一在这里落成一句中文，并去掉上游 HTTP 码与「轮询 / 自动重试 / 页面不可见」这类机制说明，
 * 面板只呈现「怎么了」，不解释实现。
 */
const SYNC_FAILURE_CODE_TEXT: Record<string, string> = {
  page_limit: "同步页数超过上限，已保留旧数据。",
  record_limit: "同步记录数超过上限，已保留旧数据。",
  restart_exceeded: "同步多次中断后已停止，请稍后重新发起同步。",
  expired: "同步会话超时结束，请重新发起同步。",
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
 * 解析作业的 error_code + error_message：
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

/** UUID 缩略：前 8 位 + 省略号；非 UUID（含空）原样返回 */
export const shortUuid = (value?: string | null): string => {
  const text = typeof value === "string" ? value.trim() : ""
  if (!text) return ""
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(text)
    ? `${text.slice(0, 8)}…`
    : text
}

/* ---------------- 危险操作的二次确认口径（/me/oj 与 /plugin/authorize 共用） ---------------- */

/**
 * 撤销插件授权的确认口径。
 * 两个入口（授权页、绑定页）共用同一份，避免「一处确认、一处直删」的漂移。
 */
export const REVOKE_AUTH_CONFIRM = {
  title: "撤销插件授权",
  message: "撤销后该插件会立即无法同步，需要重新授权才能继续。",
  confirmText: "确认撤销",
} as const

export interface UnbindConfirmInput {
  platform: string
  username: string
  /** 该平台将被删除的提交条数；null/缺省表示取不到，文案不报数字（不拿 0 冒充） */
  submits?: number | null
}

/**
 * 解绑 OJ 的确认文案：明确会删掉多少提交、插件授权是否立即失效。
 *
 * 数量只接受正整数：接口拿不到（null / 非有限数）或为 0 时退化为「全部提交记录」，
 * 不让 0 被读成「没有数据可删」。
 */
export const unbindConfirmMessage = (input: UnbindConfirmInput): string => {
  const meta = platformMetaOf(input.platform)
  const label = meta?.label ?? (input.platform || "该平台")
  const count =
    typeof input.submits === "number" && Number.isFinite(input.submits) && input.submits > 0
      ? Math.trunc(input.submits)
      : null
  const deleted =
    count === null
      ? `解绑会删除${label}在站内的全部提交记录（以及 AC、平台统计等其它数据），删除后无法恢复。`
      : `解绑会删除${label}在站内的 ${count} 条提交记录（以及 AC、平台统计等其它数据），删除后无法恢复。`
  const plugin = meta?.needsPlugin ? "该平台的插件授权也会立即失效，需要重新授权才能继续同步。" : ""
  return [deleted, plugin, `确定解绑 ${input.username} 吗？`].filter(Boolean).join("\n")
}

/**
 * 换绑到**另一个账号**的确认口径：后端会在同一事务删除旧账号在该平台的
 * 提交/比赛等事实（不可恢复），必须先把后果说清再提交；同一 handle 保存只是刷新。
 */
export interface RebindConfirmInput {
  platform: string
  currentHandle: string
  nextHandle: string
}

export const rebindConfirmMessage = (input: RebindConfirmInput): string => {
  const meta = platformMetaOf(input.platform)
  const label = meta?.label ?? (input.platform || "该平台")
  return [
    `${label}换到另一个账号会删除当前账号在本站的该平台提交与比赛记录，不可恢复。`,
    `当前账号 ${input.currentHandle} → 新账号 ${input.nextHandle}，确定继续吗？`,
  ].join("\n")
}

/**
 * 是否仍是同一个 OJ handle（同号保存不弹确认）。
 *
 * 与后端 NormalizeUsername 的同号口径对齐：牛客可粘贴个人主页链接，服务端会把它
 * 归一成链接里的数字 ID；其余平台 trim 后精确比较（CF handle 区分大小写）。
 * 后端不认识的链接会归一为空串，这里同样返回空串，所以不会被误判成同号。
 */
const NOWCODER_PROFILE_ID_RE = /\/(?:profile|users)\/([0-9]+)/i

const canonicalOjHandle = (platform: string, raw: string): string => {
  const value = raw.trim()
  if (platform.toUpperCase() !== "NOWCODER") return value
  if (/^[0-9]+$/.test(value)) return value
  if (!value.toLowerCase().includes("nowcoder.com") && !value.startsWith("/")) return ""
  return NOWCODER_PROFILE_ID_RE.exec(value)?.[1] ?? ""
}

export const isSameOjHandle = (platform: string, current: string, next: string): boolean =>
  canonicalOjHandle(platform, current) === canonicalOjHandle(platform, next)

/** 绑定用户名前端早校验（真实唯一性/归属由后端判定） */
export const checkOjUsername = (username: unknown): { ok: boolean; error: string } => {
  const value = typeof username === "string" ? username.trim() : String(username ?? "").trim()
  if (!value) return { ok: false, error: "请填写 OJ 用户名" }
  if (value.length > 64) return { ok: false, error: "用户名过长（最多 64 字符）" }
  if (/\s/.test(value)) return { ok: false, error: "用户名不能包含空格" }
  return { ok: true, error: "" }
}
