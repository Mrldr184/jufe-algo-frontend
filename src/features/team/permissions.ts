/**
 * 团队权限分支（《权限与可见性》）。
 *
 * 前端只做显示/路由守卫，**不作为权限依据**：所有写操作后端二次校验。
 * 口径：
 * - team.create/apply：学生 / 助教 / 管理员可，教师只读；
 * - team.review/remove/transfer/disband：组长或管理员；教师不可；
 * - 退出：仅普通成员（组长必须先转让）；
 * - 撤回申请：仅 PENDING 且本人。
 */
import type { UserRole } from "@/shared/stores/auth"
import type { TeamApplicationStatus, TeamRole, TeamStatus } from "./api"

/** 登录后的非教师角色才能建队/申请（管理员可参与普通建队/入队） */
export const canCreateTeam = (role: UserRole | null): boolean => role !== null && role !== "TEACHER"

/** 申请加入：与建队同一口径（教师只读） */
export const canApplyToTeam = (role: UserRole | null): boolean =>
  role !== null && role !== "TEACHER"

/** 教师只读提示（页面显示说明，不显示任何写入口） */
export const isTeacherReadOnly = (role: UserRole | null): boolean => role === "TEACHER"

/** 审批 / 治理：组长或管理员（教师不可） */
export const canGovernTeam = (role: UserRole | null, myRole: TeamRole | null): boolean => {
  if (!role || role === "TEACHER") return false
  return role === "ADMIN" || myRole === "LEADER"
}

/** 审批申请：组长（本队）或管理员 */
export const canReviewApplications = (role: UserRole | null, myRole: TeamRole | null): boolean =>
  canGovernTeam(role, myRole)

/** 普通成员可退出（组长必须先转让） */
export const canLeaveTeam = (myRole: TeamRole | null): boolean => myRole === "MEMBER"

/** 只有 PENDING 的申请可以撤回 */
export const canWithdrawApplication = (status: TeamApplicationStatus | null): boolean =>
  status === "PENDING"

/** 已处理且未读 → 显示「标记已读」 */
export const canMarkApplicationRead = (
  status: TeamApplicationStatus | null,
  viewed: boolean,
): boolean => status !== null && status !== "PENDING" && !viewed

/** 团队处于 ACTIVE 才能申请/治理解散等（已解散只读历史） */
export const isActiveTeam = (status: TeamStatus | null | undefined): boolean => status === "ACTIVE"
