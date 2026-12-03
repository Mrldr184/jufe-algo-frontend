/**
 * 角色编号唯一真相源。
 *
 * 负责人 2026-12-03 定稿：0 = 普通用户（学生）、1 = 教练 / 教师、2 = 管理员。
 * 历史编号（教练 = 2、管理员 = 1）已由后端 0004 迁移互换，
 * 前端禁止再手写 1/2 数字，一律走本文件的判断函数或 Pinia store 的 isAdmin/isCoach。
 */
export const ROLE_IDS = {
  user: 0,
  coach: 1,
  admin: 2,
} as const

export type RoleId = (typeof ROLE_IDS)[keyof typeof ROLE_IDS]

const normalizeRoleId = (roleId: unknown): number => Number(roleId ?? 0)

/** 是否管理员（roleId === 2） */
export const isAdminRole = (roleId: unknown): boolean => normalizeRoleId(roleId) === ROLE_IDS.admin

/** 是否教练 / 教师（roleId === 1） */
export const isCoachRole = (roleId: unknown): boolean => normalizeRoleId(roleId) === ROLE_IDS.coach

/** 角色 ID → 中文展示名；未知/历史脏值按普通用户展示 */
export const roleLabel = (roleId: unknown): string => {
  if (isAdminRole(roleId)) return "管理员"
  if (isCoachRole(roleId)) return "教练"
  return "普通用户"
}
