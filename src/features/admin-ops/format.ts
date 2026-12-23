/**
 * 后台审计页的展示工具（Asia/Shanghai 口径，不依赖运行环境时区）。
 *
 * 生成契约里的时间是 RFC 3339 字符串；列表与抽屉统一显示到秒，便于与后端日志对账。
 */
import { SHANGHAI_OFFSET_MS, shanghaiDateParts } from "@/shared/utils/date"
import { platformLabelOf } from "@/shared/utils/platform"
import { userRoleLabel } from "@/shared/utils/role"
import { formatUserIdentity } from "@/shared/utils/userIdentity"
import { actionLabel } from "./actionLabels"
import type { OperationLog } from "./api"

const padTwo = (value: number): string => (value < 10 ? `0${value}` : String(value))

/** RFC 3339 → YYYY-MM-DD HH:mm:ss（Asia/Shanghai）；空值/非法值 →「—」 */
export const formatAuditTime = (input: unknown): string => {
  if (typeof input !== "string" || !input) return "—"
  const date = new Date(input)
  if (Number.isNaN(date.getTime())) return "—"
  const parts = shanghaiDateParts(date)
  const seconds = new Date(date.getTime() + SHANGHAI_OFFSET_MS).getUTCSeconds()
  return (
    `${parts.year}-${padTwo(parts.month)}-${padTwo(parts.day)} ` +
    `${padTwo(parts.hour)}:${padTwo(parts.minute)}:${padTwo(seconds)}`
  )
}

/**
 * datetime-local 输入值（本地时区）→ RFC 3339（UTC，带 Z）。
 * 空值/非法值返回空串（调用方据此不拼 query）。
 */
export const toRfc3339 = (input: string): string => {
  const value = input.trim()
  if (!value) return ""
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ""
  return date.toISOString()
}

/** UUID 缩略展示（前 8 位 + 省略号）；非 UUID（业务键等）原样返回 */
export const shortId = (value: unknown): string => {
  const text = typeof value === "string" ? value : ""
  if (!text) return ""
  return /^[0-9a-f]{8}-[0-9a-f]{4}/i.test(text) ? `${text.slice(0, 8)}…` : text
}

/** 操作者展示名：优先姓名快照；系统 / 匿名动作显示「系统」 */
export const actorName = (log: OperationLog): string => {
  if (log.actor_name) return log.actor_name
  if (log.actor_id) return shortId(log.actor_id)
  return "系统"
}

/** 操作者角色徽标文案：快照角色为空表示系统任务 */
export const actorRoleLabel = (log: OperationLog): string =>
  log.actor_role ? userRoleLabel(log.actor_role) : "系统"

type UpdaterFields = {
  updated_by?: unknown
  updated_by_name?: unknown
  updated_by_username?: unknown
}

/** 系统配置最后修改者：系统写入或已解析姓名优先；已删账号明确显示未知，不拿 UUID 冒充。 */
export const systemConfigUpdaterText = (row: UpdaterFields): string => {
  if (!row.updated_by) return "系统"
  return formatUserIdentity(row.updated_by_name, row.updated_by_username)
}

/** UUID 只作悬停可查的技术标识，不上主文案。 */
export const systemConfigUpdaterTitle = (row: UpdaterFields): string =>
  typeof row.updated_by === "string" && row.updated_by ? "用户 ID " + row.updated_by : ""

const TARGET_TYPE_TEXT: Record<string, string> = {
  user: "用户",
  class: "班级",
  team: "团队",
  task: "作业/任务",
  export_job: "导出作业",
  system_config: "系统配置",
  plugin_authorization: "插件授权",
  oj_account: "OJ 绑定",
  oj_platform_binding: "OJ 平台绑定",
  roster: "名单",
  roster_import: "名单导入",
  culture_article: "文章",
  culture_honor: "荣誉",
  culture_asset: "文化素材",
  bulletin: "公告",
  broadcast: "广播",
  team_application: "入队申请",
}

/** 目标类型下拉选项（顺序固定；值与契约 target_type 一致） */
export const AUDIT_TARGET_TYPE_OPTIONS: ReadonlyArray<{ value: string; label: string }> =
  Object.entries(TARGET_TYPE_TEXT).map(([value, label]) => ({ value, label }))

/** 目标类型 → 中文；未知类型原样返回（不吞后端新增类型） */
export const targetTypeText = (type: unknown): string => {
  const key = typeof type === "string" ? type : ""
  return TARGET_TYPE_TEXT[key] ?? key
}

/** 取 detail 里的字符串值；detail 契约上是 JSON 对象，异常形状按空处理 */
const detailString = (log: OperationLog | null, key: string): string => {
  const detail = log?.detail
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return ""
  const value = (detail as Record<string, unknown>)[key]
  return typeof value === "string" ? value.trim() : ""
}

/** 插件授权目标带平台时展示平台中文名（如「插件授权 · 洛谷」），其余仍按类型 · 短 ID */
const pluginTargetLabel = (log: OperationLog): string => {
  if (log.target_type !== "plugin_authorization") return ""
  return platformLabelOf(detailString(log, "platform"))
}

/** 目标列：user 目标优先后端解析姓名；插件授权优先平台中文名；其余类型 · 短 ID。 */
export const targetText = (log: OperationLog): string => {
  const userName = typeof log.target_name === "string" ? log.target_name.trim() : ""
  if (log.target_type === "user" && userName) return userName
  const type = targetTypeText(log.target_type)
  const platform = pluginTargetLabel(log)
  if (type && platform) return `${type} · ${platform}`
  const id = shortId(log.target_id)
  if (type && id) return `${type} · ${id}`
  return type || id || "—"
}

/** 目标列的 title：保留原始类型码与完整 target_id，便于对照日志/库表 */
export const targetTitle = (log: OperationLog): string => {
  const type = targetTypeText(log.target_type)
  const rawType = log.target_type ?? ""
  const id = log.target_id ?? ""
  if (rawType === "plugin_authorization") {
    const platform = pluginTargetLabel(log)
    const readable = [type || rawType, platform].filter(Boolean).join(" · ")
    if (platform) {
      const raw = [rawType, id].filter(Boolean).join(" · ")
      return raw ? `${readable}（${raw}）` : readable
    }
    return id ? `${readable} · ${id}（${rawType}）` : `${readable}（${rawType}）`
  }
  if (type && id) return `${type} · ${id}`
  return type || id || "—"
}

/** detail 常见英文键 → 中文标签；未知键由 detailKeyLabel 原样返回 */
const DETAIL_KEY_TEXT: Record<string, string> = {
  platform: "平台",
  handle: "用户名",
  old_handle: "原用户名",
  new_handle: "新用户名",
  status: "状态",
  fromStatus: "原状态",
  toStatus: "新状态",
  fromRole: "原角色",
  toRole: "新角色",
  code_expires_at: "授权码过期时间",
  expires_at: "过期时间",
  deleted_submissions: "删除的提交数",
  deleted_plugin_authorizations: "删除的插件授权数",
  type: "类型",
  name: "名称",
  class_name: "班级名称",
  member_count: "成员数",
  targetId: "目标 ID",
  moved: "迁移人数",
  kind: "类别",
  total: "总行数",
  inserted: "新增行数",
  updated: "更新行数",
  unchanged: "未变化行数",
  error_code: "错误码",
  errorCode: "错误码",
  changed: "变更字段",
  claimed: "已认领",
  name_synced: "已同步姓名",
  has_admin_class: "有行政班",
  has_elective_class: "有选修班",
  memberships_cleared: "清理的成员关系数",
  items: "题目明细",
  targets: "目标明细",
  archivedTaskId: "归档任务 ID",
  itemId: "题目 ID",
  userId: "用户 ID",
  checked: "判定为完成",
  category: "分类",
  mime: "文件类型",
  size_bytes: "文件大小（字节）",
  asset_ids: "素材 ID 列表",
  had_honor_ref: "曾关联荣誉",
  key: "配置键",
  fields: "字段",
  teamId: "团队 ID",
  memberCount: "成员数",
  leaderId: "队长 ID",
  applicationId: "申请 ID",
  decision: "审核结果",
  jobId: "作业 ID",
  durationMs: "耗时（毫秒）",
  rows: "导出行数",
  students: "学生数",
  bytes: "文件字节数",
  targetType: "目标类型",
  format: "导出格式",
  idempotentReplay: "重复请求",
  deleted: "删除数量",
  title: "标题",
  creatorId: "创建者 ID",
  creatorRole: "创建者角色",
  startAt: "开始时间",
  dueAt: "截止时间",
  createdAt: "创建时间",
  archivedAt: "归档时间",
  counts: "数量统计",
  itemTypes: "题目类型分布",
  archiveTotals: "归档完成统计",
  done: "已完成数",
  percent: "完成百分比",
  class_id: "班级 ID",
  keyword: "关键词",
  mode: "模式",
  dry_run: "预演",
  matched: "匹配行数",
  detached: "解除关联行数",
  adminClassMatched: "匹配行政班",
  electiveClassMatched: "匹配选修班",
  problemKey: "题目键",
  problemName: "题目名称",
  targetCount: "目标人数",
  manualTitle: "手工题目标题",
}

/** detail 键 → 中文标签；未收录原样返回（页面可并列原始 key） */
export const detailKeyLabel = (key: unknown): string => {
  const text = typeof key === "string" ? key : ""
  if (!text) return ""
  return DETAIL_KEY_TEXT[text] ?? text
}

/** detail 的键值对（detail 契约上是 JSON 对象；异常形状按空处理） */
export const detailEntries = (log: OperationLog | null): [string, unknown][] => {
  const detail = log?.detail
  if (!detail || typeof detail !== "object" || Array.isArray(detail)) return []
  return Object.entries(detail)
}

export { actionLabel }

/** detail 的单个值展示：字符串原样；对象/数组缩进展开；null 显示 null */
export const formatDetailValue = (value: unknown): string => {
  if (typeof value === "string") return value
  if (value === null) return "null"
  if (typeof value === "number" || typeof value === "boolean") return String(value)
  try {
    return JSON.stringify(value, null, 2) ?? "—"
  } catch {
    return "—"
  }
}
