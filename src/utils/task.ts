/**
 * 二期任务系统展示口径与跨组件刷新事件（spec §8 / §11.3）。
 *
 * 1) 三类 item / 三类 target / 任务状态的文案与色类只在这里映射一次，页面禁止手写 if-else；
 * 2) 任务写操作（建/改/归档/人工确认）成功后统一 dispatch TASK_UPDATED_EVENT：App.vue 的
 *    侧栏「任务」红点与首页「我的未完成任务」卡据此刷新；
 * 3) 时间字段一律是 unix 秒（后端口径 Asia/Shanghai），页面展示与 datetime-local 互转都走这里。
 */

import { SHANGHAI_OFFSET_MS, shanghaiDateParts } from "./date"
import { isAdminRole, isCoachRole, isTeacherRole } from "./role"

/** 任务数据变更事件：建 / 改（归档+新建）/ 归档 / 人工确认后统一广播 */
export const TASK_UPDATED_EVENT = "juxfe:task-updated"

/** 广播任务数据变更（浏览器环境下安全调用） */
export const emitTaskUpdated = (): void => {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(TASK_UPDATED_EVENT))
}

/** 监听任务数据变更；返回取消监听函数 */
export const onTaskUpdated = (handler: () => void): (() => void) => {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(TASK_UPDATED_EVENT, handler)
  return () => window.removeEventListener(TASK_UPDATED_EVENT, handler)
}

export type TaskItemType = "problem" | "count" | "manual"
export type TaskTargetType = "class" | "team" | "user"
export type TaskStatus = "active" | "archived"
export type TaskItemSource = "auto" | "manual" | "none"

/** 任务项类型文案（三类 item，spec §8.2） */
export const TASK_ITEM_TYPE_LABELS: Record<TaskItemType, string> = {
  problem: "指定题",
  count: "刷题量",
  manual: "手动项",
}

/** 布置对象类型文案（spec §8.3） */
export const TASK_TARGET_TYPE_LABELS: Record<TaskTargetType, string> = {
  class: "班级",
  team: "团队",
  user: "个人",
}

/** 指定题只允许有完整流水（提交记录）的 5 个平台；力扣无完整流水，只能刷题量/手动项（spec §8.2） */
export const TASK_PROBLEM_PLATFORMS = ["CodeForces", "AtCoder", "NowCoder", "LuoGu", "QOJ"] as const

/** 任务列表单页大小（后端 pageSize 上限 50） */
export const TASK_PAGE_SIZE = 10

/** 页面「数据同步至 xx」格式化；0 / 非法值返回「—」 */
export const formatTaskSyncTime = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  const pad = (input: number) => String(input).padStart(2, "0")
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)} ${pad(parts.hour)}:${pad(parts.minute)}`
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD；0 / 非法值返回「—」 */
export const formatTaskDate = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  return (
    parts.year +
    "-" +
    String(parts.month).padStart(2, "0") +
    "-" +
    String(parts.day).padStart(2, "0")
  )
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD HH:mm；0 / 非法值返回「—」 */
export const formatTaskDateTime = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  return (
    formatTaskDate(value) +
    " " +
    String(parts.hour).padStart(2, "0") +
    ":" +
    String(parts.minute).padStart(2, "0")
  )
}

/** 秒级时间戳 → 北京时间 MM-DD HH:mm（列表截止时间用，节省宽度）；0 / 非法值返回「—」 */
export const formatTaskShortDateTime = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  return (
    String(parts.month).padStart(2, "0") +
    "-" +
    String(parts.day).padStart(2, "0") +
    " " +
    String(parts.hour).padStart(2, "0") +
    ":" +
    String(parts.minute).padStart(2, "0")
  )
}

/** 秒级时间戳 → datetime-local 输入框值（按北京时间，YYYY-MM-DDTHH:mm）；0 / 非法值返回空串 */
export const secondsToShanghaiInput = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return ""
  const parts = shanghaiDateParts(new Date(value * 1000))
  const pad = (input: number) => String(input).padStart(2, "0")
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}T${pad(parts.hour)}:${pad(parts.minute)}`
}

/** datetime-local 输入框值（按北京时间理解）→ 秒级时间戳；空 / 非法值返回 0 */
export const shanghaiInputToSeconds = (input: string): number => {
  const value = String(input || "").trim()
  const matched = value.match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/)
  if (!matched) return 0
  const [, year, month, day, hour, minute] = matched
  const utcMs =
    Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)) -
    SHANGHAI_OFFSET_MS
  if (!Number.isFinite(utcMs)) return 0
  return Math.floor(utcMs / 1000)
}

/** 默认开始时间输入值：当前整分钟（北京时间） */
export const defaultTaskStartInput = (now: Date = new Date()): string => {
  const rounded = new Date(Math.floor(now.getTime() / 60000) * 60000)
  return secondsToShanghaiInput(Math.floor(rounded.getTime() / 1000))
}

/** 默认截止时间输入值：开始 + 7 天（北京时间） */
export const defaultTaskDueInput = (startInput: string): string => {
  const start = shanghaiInputToSeconds(startInput)
  if (!start) return ""
  return secondsToShanghaiInput(start + 7 * 24 * 60 * 60)
}

/** 任务状态文案：归档优先，其次过期/进行中（spec §8.4） */
export const taskStatusLabel = (status: unknown, expired = false): string => {
  if (String(status || "") === "archived") return "已归档"
  return expired ? "已过期" : "进行中"
}

/** 任务状态 → 公共状态色类（.st.ok/.wait/.none） */
export const taskStatusClass = (status: unknown, expired = false): "ok" | "wait" | "none" => {
  if (String(status || "") === "archived") return "none"
  return expired ? "wait" : "ok"
}

/** 任务项完成来源文案：人工确认 / 自动判定 / 未完成 */
export const taskItemSourceLabel = (done: boolean, source: unknown): string => {
  if (!done) return "未完成"
  return String(source || "") === "manual" ? "人工确认" : "自动判定"
}

/** 任务项完成来源 → 公共状态色类 */
export const taskItemSourceClass = (done: boolean, source: unknown): "ok" | "wait" | "none" => {
  if (!done) return "none"
  return String(source || "") === "manual" ? "wait" : "ok"
}

/** 进度百分比（0-100，四舍五入）；没有任务项时返回 0 */
export const taskProgressPercent = (doneItems: unknown, totalItems: unknown): number => {
  const total = Math.max(0, Math.floor(Number(totalItems) || 0))
  if (total === 0) return 0
  const done = Math.min(total, Math.max(0, Math.floor(Number(doneItems) || 0)))
  return Math.round((done / total) * 100)
}

/** 目标对象唯一 key（去重 / 勾选状态用） */
export const taskTargetKey = (target: { targetType: string; targetId: number }): string =>
  String(target.targetType || "") + ":" + String(Number(target.targetId) || 0)

/** 目标对象展示文案：有名称用名称，没有名称回退「类型 #id」 */
export const formatTaskTargetLabel = (target: {
  targetType: string
  targetId: number
  targetName?: string
}): string => {
  const name = String(target.targetName || "").trim()
  if (name) return name
  const type = String(target.targetType || "") as TaskTargetType
  return (TASK_TARGET_TYPE_LABELS[type] || "对象") + " #" + String(Number(target.targetId) || 0)
}

/** 是否是管理角色（教师/助教/管理员）：可看统计、导出、手动确认、建手动项（spec §3.2） */
export const canViewTaskStatsRole = (roleId: unknown): boolean =>
  isAdminRole(roleId) || isCoachRole(roleId) || isTeacherRole(roleId)

/** 是否可建手动项 / 手动确认（教师/助教/管理员，spec §8.3） */
export const canUseManualTaskItems = (roleId: unknown): boolean => canViewTaskStatsRole(roleId)
