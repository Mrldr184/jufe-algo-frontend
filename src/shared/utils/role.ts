/**
 * 角色编号唯一真相源。
 *
 * 二期（2026-12-05）定稿：0 = 学生、1 = 助教（原「教练」改称呼，仍有 OJ）、
 * 2 = 管理员、3 = 教师（真老师、无 OJ、不进后台）。
 * 后端 0007 迁移把 users.role_id 的 CHECK 放宽到 0–3；
 * 前端禁止再手写数字，一律走本文件的判断函数或 Pinia store 的 isAdmin/isCoach/isTeacher。
 */
export const ROLE_IDS = {
  user: 0,
  coach: 1,
  admin: 2,
  teacher: 3,
} as const

export type RoleId = (typeof ROLE_IDS)[keyof typeof ROLE_IDS]

const normalizeRoleId = (roleId: unknown): number => Number(roleId ?? 0)

/** 是否管理员（roleId === 2） */
export const isAdminRole = (roleId: unknown): boolean => normalizeRoleId(roleId) === ROLE_IDS.admin

/** 是否助教（roleId === 1；历史命名保留 coach，语义已从「教练」改为「助教」） */
export const isCoachRole = (roleId: unknown): boolean => normalizeRoleId(roleId) === ROLE_IDS.coach

/** 是否教师（roleId === 3，真老师、无 OJ；教师/助教/管理员可进全组状态） */
export const isTeacherRole = (roleId: unknown): boolean =>
  normalizeRoleId(roleId) === ROLE_IDS.teacher

/** 登录后默认落地页：教师/助教 → 全组状态；管理员 → 后台首页；学生 → 首页（R15） */
export const roleLandingPath = (roleId: unknown): string => {
  const normalized = normalizeRoleId(roleId)
  if (isAdminRole(normalized)) return "/dashboard"
  if (isCoachRole(normalized) || isTeacherRole(normalized)) return "/coach/overview"
  return "/"
}

/** 角色 ID → 中文展示名；未知/历史脏值按学生展示 */
export const roleLabel = (roleId: unknown): string => {
  const normalized = normalizeRoleId(roleId)
  if (isTeacherRole(normalized)) return "教师"
  if (isAdminRole(normalized)) return "管理员"
  if (isCoachRole(normalized)) return "助教"
  return "学生"
}

/* ---------------- 新架构：后端字符串角色（UserRole，《权限与可见性》） ---------------- */

/** 字符串角色 → 中文展示名（与 v1 roleId 口径一致：学生/助教/管理员/教师） */
export const ROLE_LABELS: Record<string, string> = {
  STUDENT: "学生",
  ASSISTANT: "助教",
  ADMIN: "管理员",
  TEACHER: "教师",
}

/** UserRole → 中文名；未知值原样返回（不吞掉服务端新枚举） */
export const userRoleLabel = (role: unknown): string => {
  const key = typeof role === "string" ? role : ""
  return ROLE_LABELS[key] ?? key
}

/** 用户状态（UserStatus）→ 中文名 */
export const USER_STATUS_LABELS: Record<string, string> = {
  ACTIVE: "正常",
  LEFT: "离校",
  GRADUATED: "毕业",
  DISABLED: "已禁用",
}

export const userStatusLabel = (status: unknown): string => {
  const key = typeof status === "string" ? status : ""
  return USER_STATUS_LABELS[key] ?? key
}
