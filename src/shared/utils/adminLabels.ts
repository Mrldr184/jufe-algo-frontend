/**
 * 后台展示文案（W2-18）：后端字符串枚举 → 中文。
 *
 * 与 v1 的 @/shared/utils/admin.ts（小写枚举 + 秒级时间戳）分开：
 * 新契约用大写下划线枚举（UserStatus/ClassType/ClassStatus/RosterKind/RosterImportStatus）
 * 与 RFC 3339 时间戳，两套口径不要混用（v1 那套是历史数据口径）。
 */

export const USER_STATUS_TEXT: Record<string, string> = {
  ACTIVE: "正常",
  LEFT: "离校",
  GRADUATED: "毕业",
  DISABLED: "已禁用",
}

/** 用户状态 → 中文；未知值原样返回（不吞服务端新枚举） */
export const statusText = (status: unknown): string => {
  const key = typeof status === "string" ? status : ""
  return USER_STATUS_TEXT[key] ?? key
}

/** 用户状态 → 五态色类（.st 的 ok/wait/none/bad） */
export const statusTone = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (status) {
    case "ACTIVE":
      return "ok"
    case "LEFT":
    case "GRADUATED":
      return "wait"
    case "DISABLED":
      return "bad"
    default:
      return "none"
  }
}

export const CLASS_TYPE_TEXT: Record<string, string> = {
  ADMIN: "行政班",
  ELECTIVE: "选课班",
}

export const classTypeText = (type: unknown): string => {
  const key = typeof type === "string" ? type : ""
  return CLASS_TYPE_TEXT[key] ?? key
}

export const CLASS_STATUS_TEXT: Record<string, string> = {
  ACTIVE: "在用",
  ARCHIVED: "已归档",
}

export const classStatusText = (status: unknown): string => {
  const key = typeof status === "string" ? status : ""
  return CLASS_STATUS_TEXT[key] ?? key
}

export const ROSTER_KIND_TEXT: Record<string, string> = {
  ADMIN: "行政班名单",
  ELECTIVE: "选课班名单",
}

export const rosterKindText = (kind: unknown): string => {
  const key = typeof kind === "string" ? kind : ""
  return ROSTER_KIND_TEXT[key] ?? key
}

export const ROSTER_STATUS_TEXT: Record<string, string> = {
  SUCCEEDED: "成功",
  FAILED: "失败",
}

export const rosterStatusText = (status: unknown): string => {
  const key = typeof status === "string" ? status : ""
  return ROSTER_STATUS_TEXT[key] ?? key
}

export const rosterStatusTone = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (status) {
    case "SUCCEEDED":
      return "ok"
    case "FAILED":
      return "bad"
    default:
      return "none"
  }
}
