/**
 * 二期后台（F6）展示口径与跨组件刷新事件。
 *
 * - 角色复用 @/shared/utils/role；这里只放后台独有的「班级类型 / 用户状态 / 名单批次」文案与校验；
 * - 后台写操作（导入 / 班级 / 用户 / 教师账号 / 团队治理 / 任务归档 / 文化审核）成功后广播
 *   ADMIN_TODO_EVENT：App.vue 侧栏「后台管理」红点（文化待审 + 失败导入批次）据此刷新。
 */

import { formatTeamDateTime } from "./team"

export const ADMIN_TODO_EVENT = "jufe:admin-todo-updated"

/** 广播后台待办变化（浏览器环境下安全调用） */
export const emitAdminTodoUpdated = (): void => {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(ADMIN_TODO_EVENT))
}

/** 监听后台待办变化；返回取消监听函数 */
export const onAdminTodoUpdated = (handler: () => void): (() => void) => {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(ADMIN_TODO_EVENT, handler)
  return () => window.removeEventListener(ADMIN_TODO_EVENT, handler)
}

/** 班级类型文案 */
export const classTypeLabel = (type: unknown): string => {
  switch (String(type || "")) {
    case "admin":
      return "行政班"
    case "elective":
      return "选班班"
    default:
      return "班级"
  }
}

/** 用户账号状态文案 */
export const userStatusLabel = (status: unknown): string => {
  switch (String(status || "")) {
    case "active":
      return "在读"
    case "left":
      return "离校"
    case "graduated":
      return "毕业"
    case "disabled":
      return "禁用"
    default:
      return "未知状态"
  }
}

/** 用户账号状态 → 公共状态色类（.st.ok/.wait/.none/.bad） */
export const userStatusClass = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (String(status || "")) {
    case "active":
      return "ok"
    case "left":
    case "graduated":
      return "wait"
    case "disabled":
      return "bad"
    default:
      return "none"
  }
}

/** 后台用户角色筛选选项（0 学生 / 1 助教 / 2 管理员 / 3 教师） */
export const ADMIN_ROLE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "全部角色" },
  { value: "0", label: "学生" },
  { value: "1", label: "助教" },
  { value: "2", label: "管理员" },
  { value: "3", label: "教师" },
]

/** 用户状态筛选/编辑选项 */
export const USER_STATUS_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "active", label: "在读" },
  { value: "left", label: "离校" },
  { value: "graduated", label: "毕业" },
  { value: "disabled", label: "禁用" },
]

/** 名单类型文案 */
export const rosterKindLabel = (kind: unknown): string => {
  switch (String(kind || "")) {
    case "admin":
      return "行政班名单"
    case "elective":
      return "选班班名单"
    default:
      return "名单"
  }
}

/** 名单批次状态文案 */
export const rosterBatchStatusLabel = (status: unknown): string => {
  switch (String(status || "")) {
    case "previewed":
      return "待确认"
    case "committed":
      return "已导入"
    case "failed":
      return "失败"
    default:
      return "未知状态"
  }
}

/** 名单批次状态 → 公共状态色类 */
export const rosterBatchStatusClass = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (String(status || "")) {
    case "committed":
      return "ok"
    case "previewed":
      return "wait"
    case "failed":
      return "bad"
    default:
      return "none"
  }
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD HH:mm；0/非法值给「—」 */
export const formatAdminDateTime = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  return formatTeamDateTime(value)
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD；0/非法值给「—」 */
export const formatAdminDate = (seconds: unknown): string =>
  formatAdminDateTime(seconds).slice(0, 10)

/* ---------------- 学号（v1 单列 student_id：10 位原值 + 7 位派生只读） ---------------- */

const STUDENT_ID_7_PATTERN = /^[0-9]{7}$/
const STUDENT_ID_10_PATTERN = /^[0-9]{10}$/

/** 7 位学号 → 10 位学号；非法返回空串 */
export const studentId10From7 = (seven: unknown): string => {
  const value = String(seven || "").trim()
  if (!STUDENT_ID_7_PATTERN.test(value)) return ""
  return "22" + value.slice(0, 3) + "0" + value.slice(3)
}

/** 10 位学号 → 7 位学号（仅接受 22 开头、第 5 位为 0 的规则内格式）；非法返回空串 */
export const studentId7From10 = (ten: unknown): string => {
  const value = String(ten || "").trim()
  if (
    !STUDENT_ID_10_PATTERN.test(value) ||
    !value.startsWith("22") ||
    value.charAt(2) !== "0" ||
    value.charAt(5) !== "0"
  ) {
    return ""
  }
  return value.slice(2, 5) + value.slice(6)
}

/**
 * 后台学号输入归一化（v1 单列 student_id）：
 * - 接受 7 位或 10 位数字（后端 NormalizeStudentNo 同样口径，保存时以 10 位写入单列）；
 * - 7 位按规则补成 10 位，10 位反推只读的 7 位派生值；
 * - 空输入表示清空学号。
 */
export const normalizeStudentIdInput = (
  input: unknown,
): { studentId10: string; studentId7: string; error: string } => {
  const value = String(input || "").trim()
  if (!value) return { studentId10: "", studentId7: "", error: "" }
  if (STUDENT_ID_7_PATTERN.test(value)) {
    return { studentId10: studentId10From7(value), studentId7: value, error: "" }
  }
  if (STUDENT_ID_10_PATTERN.test(value)) {
    const derived7 = studentId7From10(value)
    if (!derived7) {
      return { studentId10: "", studentId7: "", error: "学号不符合 7/10 位映射规则" }
    }
    return { studentId10: value, studentId7: derived7, error: "" }
  }
  return { studentId10: "", studentId7: "", error: "学号应为 7 位或 10 位数字" }
}

/** 后台待办汇总：文化待审 + 失败导入批次（R15 / B6 口径） */
export const sumAdminTodo = (culturePending: unknown, failedRosterBatches: unknown): number => {
  const culture = Math.max(0, Math.floor(Number(culturePending) || 0))
  const roster = Math.max(0, Math.floor(Number(failedRosterBatches) || 0))
  return culture + roster
}
