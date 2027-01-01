/**
 * 角色与用户状态的中文展示名。
 *
 * 角色是后端字符串枚举 UserRole（STUDENT/ASSISTANT/ADMIN/TEACHER，《权限与可见性》），
 * 前端不做编号换算：权限判断走 auth store 的 isAdmin/isAssistant/isTeacher/isStaff，
 * 本文件只负责「枚举 → 中文」，未知枚举原样返回（不吞掉服务端新增值）。
 */

/** 字符串角色 → 中文展示名（学生/助教/管理员/教师） */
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
