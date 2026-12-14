/**
 * features/team 展示口径（W4-11）。
 *
 * 新契约是 **大写枚举 + RFC3339 字符串**，与 shared/utils/team.ts 的旧 v1 口径
 * （unix 秒 / 小写枚举）不兼容；按新契约不复用旧文件，统一收在域内，避免两套
 * 时间/状态口径漂移。
 */
import { problemMessage, type Problem } from "@/shared/api/problem"
import { shanghaiDateParts } from "@/shared/utils/date"
import type {
  TeamApplication,
  TeamApplicationStatus,
  TeamBadgeCounts,
  TeamRole,
  TeamStatus,
} from "./api"

/** 含队长最多 10 人（08 §2.12-1；与后端 Team.member_count maximum 一致） */
export const TEAM_MAX_MEMBERS = 10

/** 团队列表 / 申请列表单页大小（契约 limit 1..100，默认 20） */
export const TEAM_PAGE_SIZE = 20

const padTwo = (value: number): string => (value < 10 ? "0" + value : String(value))

/** RFC3339 → Date；空 / 非法返回 null（绝不把非法值兜成当前时间） */
export const parseTeamDateTime = (value: string | null | undefined): Date | null => {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** RFC3339 → 北京时间 YYYY-MM-DD；空/非法 → 「—」 */
export const formatTeamDate = (value: string | null | undefined): string => {
  const date = parseTeamDateTime(value)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  return parts.year + "-" + padTwo(parts.month) + "-" + padTwo(parts.day)
}

/** RFC3339 → 北京时间 YYYY-MM-DD HH:mm；空/非法 → 「—」 */
export const formatTeamDateTime = (value: string | null | undefined): string => {
  const date = parseTeamDateTime(value)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  return formatTeamDate(value) + " " + padTwo(parts.hour) + ":" + padTwo(parts.minute)
}

/** RFC3339 → 北京时间 MM-DD HH:mm（列表省宽度）；空/非法 → 「—」 */
export const formatTeamShortDateTime = (value: string | null | undefined): string => {
  const date = parseTeamDateTime(value)
  if (!date) return "—"
  const parts = shanghaiDateParts(date)
  return (
    padTwo(parts.month) +
    "-" +
    padTwo(parts.day) +
    " " +
    padTwo(parts.hour) +
    ":" +
    padTwo(parts.minute)
  )
}

/* ---------------- 枚举文案 / 公共状态色类（.st.ok/.wait/.none/.bad） ---------------- */

const TEAM_STATUS_LABELS: Record<TeamStatus, string> = {
  ACTIVE: "正常",
  DISBANDED: "已解散",
}

/** 团队状态文案（ACTIVE=正常 / DISBANDED=已解散） */
export const teamStatusLabel = (status: unknown): string => {
  const key = String(status ?? "") as TeamStatus
  return TEAM_STATUS_LABELS[key] ?? "未知状态"
}

/** 团队状态 → 公共状态色类 */
export const teamStatusClass = (status: unknown): "ok" | "none" => {
  return status === "ACTIVE" ? "ok" : "none"
}

const TEAM_ROLE_LABELS: Record<TeamRole, string> = {
  LEADER: "组长",
  MEMBER: "成员",
}

/** 队内角色文案 */
export const teamRoleLabel = (role: unknown): string => {
  const key = String(role ?? "") as TeamRole
  return TEAM_ROLE_LABELS[key] ?? "成员"
}

/** 当前用户与团队的关系文案（my_role 为 null 表示未加入/申请中） */
export const teamMyRoleLabel = (role: unknown): string => {
  if (role === "LEADER") return "组长"
  if (role === "MEMBER") return "成员"
  return "未加入"
}

const APPLICATION_STATUS_LABELS: Record<TeamApplicationStatus, string> = {
  PENDING: "待审批",
  APPROVED: "已通过",
  REJECTED: "已拒绝",
  CANCELLED: "已撤回",
}

/** 入队申请状态文案 */
export const teamApplicationStatusLabel = (status: unknown): string => {
  const key = String(status ?? "") as TeamApplicationStatus
  return APPLICATION_STATUS_LABELS[key] ?? "未知状态"
}

/** 入队申请状态 → 公共状态色类 */
export const teamApplicationStatusClass = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  if (status === "APPROVED") return "ok"
  if (status === "PENDING") return "wait"
  if (status === "REJECTED") return "bad"
  return "none"
}

/** 成员数展示：n / 10（数值列右对齐、tabular-nums）；缺失 → 「—」，不兜 0 */
export const teamMemberCountText = (count: unknown): string => {
  if (count === null || count === undefined) return "—"
  const value = Number(count)
  if (!Number.isFinite(value)) return "—"
  return Math.max(0, Math.floor(value)) + " / " + TEAM_MAX_MEMBERS
}

/** 统计数字展示：千分位（与 nullableCountText 同一分隔规则），最多 1 位小数；null/非法 → 「—」（数值 0 仍显示 0） */
export const teamNumberText = (value: unknown): string => {
  if (value === null || value === undefined) return "—"
  const num = Number(value)
  if (!Number.isFinite(num)) return "—"
  return num.toLocaleString("zh-CN", { maximumFractionDigits: 1 })
}

/** 申请结果未读（红点口径：已处理且 viewed_by_applicant=false） */
export const hasUnreadApplicationResult = (application: TeamApplication): boolean =>
  application.status !== "PENDING" && application.viewed_by_applicant === false

/** 我的申请结果一句话：申请人在团队列表页清红点时看到的那句（含后果与下一步） */
export const teamApplicationResultText = (application: TeamApplication): string => {
  const team = "「" + (application.team_name || "该团队") + "」"
  if (application.status === "APPROVED") {
    return "你加入" + team + "的申请已通过，现在可以查看团队详情。"
  }
  if (application.status === "REJECTED") {
    const reason = (application.reason ?? "").trim()
    return "你加入" + team + "的申请被拒绝。" + (reason ? "理由：" + reason : "")
  }
  if (application.status === "CANCELLED") {
    return "你对" + team + "的入队申请已撤回。"
  }
  return ""
}

/* ---------------- 红点口径 ---------------- */

/** 团队红点总数：组长看待审批数，非组长看我的申请未读数；两者互斥但求和更稳 */
export const teamBadgeTotal = (counts: TeamBadgeCounts | null | undefined): number => {
  if (!counts) return 0
  const pending = Math.max(0, Math.floor(Number(counts.pending_applications) || 0))
  const updates = Math.max(0, Math.floor(Number(counts.application_updates) || 0))
  return pending + updates
}

/** 红点文本：超过 99 显示 99+ */
export const teamBadgeText = (value: unknown): string => {
  const num = Math.floor(Number(value) || 0)
  if (num <= 0) return ""
  return num > 99 ? "99+" : String(num)
}

/* ---------------- 写操作错误提示映射（故障兜底，不覆盖后端 detail） ---------------- */

export type TeamActionContext =
  "create" | "update" | "apply" | "decide" | "withdraw" | "leave" | "kick" | "transfer" | "disband"

/**
 * 团队写操作失败 → 中文提示。
 * 优先后端 problem.detail（后端已给中文与精确原因）；detail 缺失时按 code + 操作上下文
 * 兜底，保证「一人一队 / 满员 / 重复申请」不会只剩一句“资源已存在”。
 */
export const teamActionErrorMessage = (problem: Problem, context: TeamActionContext): string => {
  const detail = problem.detail?.trim()
  if (detail) return detail

  const code = problem.code
  if (context === "apply") {
    if (code === "ALREADY_EXISTS") return "你已提交过该团队的申请，请等待组长审批"
    if (code === "FAILED_PRECONDITION") return "你已加入其他团队，或该团队已满员/已解散"
    if (problem.status === 403) return "教师账号只能查看团队，不能申请入队"
  }
  if (context === "create") {
    if (code === "ALREADY_EXISTS") return "你已加入其他团队，或该队名已被占用"
    if (problem.status === 403) return "教师账号不能创建团队"
  }
  if (context === "update" && code === "ALREADY_EXISTS") return "该队名已被其他团队占用"
  if (context === "update" && code === "FAILED_PRECONDITION") return "团队已解散，不能再修改"
  if (context === "decide") {
    if (code === "FAILED_PRECONDITION") return "该申请已被处理，或团队已满员/已解散"
    if (problem.status === 403) return "只有组长或管理员可以审批申请"
  }
  if (context === "withdraw") {
    if (code === "FAILED_PRECONDITION") return "只有待审批的申请可以撤回"
    if (problem.status === 403) return "只能撤回自己提交的申请"
  }
  if (context === "leave" && code === "FAILED_PRECONDITION") {
    return "组长不能直接退出，请先把队长转让给其他成员"
  }
  if (context === "kick" && code === "FAILED_PRECONDITION") {
    return "不能移出组长，请先转让队长或解散团队"
  }
  if (context === "transfer" && code === "UNPROCESSABLE") {
    return "只能把队长转让给本队成员"
  }
  if (context === "disband" && code === "UNPROCESSABLE") {
    return "输入的队名与当前队名不一致，请重新输入"
  }
  if (context === "disband" && code === "FAILED_PRECONDITION") return "团队已解散"
  return problemMessage(problem)
}
