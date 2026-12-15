/**
 * 文化域字段级权限（前端只做显示/入口控制；后端仍会二次校验，《权限与可见性》）。
 *
 * - 审核 status：staff（助教/教师/管理员）；
 * - 置顶 pinned：culture.pin = 教师/管理员（助教不能置顶）；
 * - 荣誉墙写：culture.honor_write = 管理员/教师（助教/学生只读）；
 * - 内容编辑：作者本人；staff 亦允许（后端对内容字段判权限）。
 */
import type { UserRole } from "@/shared/stores/auth"

export const isCultureStaff = (role: UserRole | null | undefined): boolean =>
  role === "ASSISTANT" || role === "ADMIN" || role === "TEACHER"

/** 审核投稿（PENDING → PUBLISHED / REJECTED） */
export const canReviewCulture = (role: UserRole | null | undefined): boolean => isCultureStaff(role)

/** 置顶（全局 ≤3 篇；只有教师/管理员有 culture.pin） */
export const canPinCulture = (role: UserRole | null | undefined): boolean =>
  role === "ADMIN" || role === "TEACHER"

/** 荣誉墙新增/编辑/删除（culture.honor_write） */
export const canWriteCultureHonor = (role: UserRole | null | undefined): boolean =>
  role === "ADMIN" || role === "TEACHER"

/** 文章内容编辑：作者本人或 staff */
export const canEditCultureContent = (
  role: UserRole | null | undefined,
  authorId: string | null | undefined,
  userId: string | null | undefined,
): boolean => {
  if (!authorId || !userId) return false
  return authorId === userId || isCultureStaff(role)
}
