/**
 * 任务表单校验（纯函数；单测直接覆盖，页面只渲染结果）。
 *
 * 对齐 《任务》 / R-W4-12 与 components/task.yaml：
 * - 标题 1..200；说明 ≤2000；
 * - 时间窗 due > start 且跨度 ≤366 天（前端即时校验，后端仍会 422 兜底）；
 * - targets 1..50；items 1..50；
 * - PROBLEM：平台必须在 5 个白名单内（力扣禁止），problem_key 1..128；
 * - COUNT：target_count 整数 1..10000；
 * - MANUAL：manual_title 1..200，manual_desc ≤2000。
 *
 * 返回的 request 为 null 表示不能提交；字段错误用 key 渲染，题项错误按数组下标。
 */
import type { TaskCreateRequest, TaskItemInput, TaskItemType, TaskTargetInput } from "./api"
import { TASK_LIMITS, isTaskProblemPlatform } from "./constants"
import { fromDateTimeLocal } from "./datetime"
import { DAY_MS } from "@/shared/utils/date"

export interface TaskDraftItem {
  type: TaskItemType
  platform?: string | null
  problem_key?: string | null
  problem_name?: string | null
  problem_url?: string | null
  target_count?: number | null
  manual_title?: string | null
  manual_desc?: string | null
}

export interface TaskDraft {
  title: string
  description: string
  startAt: string
  dueAt: string
  targets: TaskTargetInput[]
  items: TaskDraftItem[]
}

export interface TaskDraftValidation {
  valid: boolean
  fieldErrors: Record<string, string>
  itemErrors: Record<number, string>
  request: TaskCreateRequest | null
}

const trimText = (value: unknown): string => (typeof value === "string" ? value.trim() : "")

const validateItem = (item: TaskDraftItem, index: number): string => {
  if (item.type === "PROBLEM") {
    if (!isTaskProblemPlatform(item.platform)) {
      return (
        "第 " +
        String(index + 1) +
        " 题：指定题平台必须是 CodeForces/AtCoder/牛客/洛谷/QOJ 之一（力扣不能指定题）"
      )
    }
    const key = trimText(item.problem_key)
    if (!key) return "第 " + String(index + 1) + " 题：题目 key 不能为空"
    if (key.length > TASK_LIMITS.problemKey) return "第 " + String(index + 1) + " 题：题目 key 过长"
    if (trimText(item.problem_name).length > TASK_LIMITS.problemName) {
      return "第 " + String(index + 1) + " 题：题名过长"
    }
    if (trimText(item.problem_url).length > TASK_LIMITS.problemUrl) {
      return "第 " + String(index + 1) + " 题：题目链接过长"
    }
    return ""
  }
  if (item.type === "COUNT") {
    const count = Number(item.target_count)
    if (!Number.isInteger(count) || count < 1 || count > TASK_LIMITS.targetCount) {
      return (
        "第 " +
        String(index + 1) +
        " 题：计题数必须是 1.." +
        String(TASK_LIMITS.targetCount) +
        " 的整数"
      )
    }
    return ""
  }
  if (item.type === "MANUAL") {
    const title = trimText(item.manual_title)
    if (!title) return "第 " + String(index + 1) + " 题：人工题标题不能为空"
    if (title.length > TASK_LIMITS.manualTitle)
      return "第 " + String(index + 1) + " 题：人工题标题过长"
    if (trimText(item.manual_desc).length > TASK_LIMITS.manualDesc) {
      return "第 " + String(index + 1) + " 题：人工题说明过长"
    }
    return ""
  }
  return "第 " + String(index + 1) + " 题：未知题项类型"
}

const buildItemInput = (item: TaskDraftItem, index: number): TaskItemInput => {
  const base: TaskItemInput = { type: item.type, sort: index }
  if (item.type === "PROBLEM") {
    const platform = item.platform as TaskItemInput["platform"]
    const name = trimText(item.problem_name)
    const url = trimText(item.problem_url)
    return {
      ...base,
      platform,
      problem_key: trimText(item.problem_key),
      ...(name ? { problem_name: name } : {}),
      ...(url ? { problem_url: url } : {}),
    }
  }
  if (item.type === "COUNT") {
    return { ...base, target_count: Math.floor(Number(item.target_count)) }
  }
  const desc = trimText(item.manual_desc)
  return {
    ...base,
    manual_title: trimText(item.manual_title),
    ...(desc ? { manual_desc: desc } : {}),
  }
}

/** 校验草稿；valid=true 时 request 一定非 null */
export const validateTaskDraft = (draft: TaskDraft): TaskDraftValidation => {
  const fieldErrors: Record<string, string> = {}
  const itemErrors: Record<number, string> = {}

  const title = trimText(draft.title)
  if (!title) fieldErrors.title = "任务标题不能为空"
  else if (title.length > TASK_LIMITS.title) {
    fieldErrors.title = "任务标题不能超过 " + String(TASK_LIMITS.title) + " 个字符"
  }

  if (trimText(draft.description).length > TASK_LIMITS.description) {
    fieldErrors.description = "说明不能超过 " + String(TASK_LIMITS.description) + " 个字符"
  }

  const start = fromDateTimeLocal(draft.startAt)
  const due = fromDateTimeLocal(draft.dueAt)
  if (!start) fieldErrors.startAt = "开始时间格式不正确"
  if (!due) fieldErrors.dueAt = "截止时间格式不正确"
  if (start && due) {
    const span = new Date(due).getTime() - new Date(start).getTime()
    if (span <= 0) fieldErrors.dueAt = "截止时间必须晚于开始时间"
    else if (span > TASK_LIMITS.spanDays * DAY_MS) {
      fieldErrors.dueAt = "起止时间跨度不能超过 " + String(TASK_LIMITS.spanDays) + " 天"
    }
  }

  const targets = draft.targets ?? []
  if (targets.length < 1) fieldErrors.targets = "至少选择 1 个布置对象"
  else if (targets.length > TASK_LIMITS.targets) {
    fieldErrors.targets = "布置对象不能超过 " + String(TASK_LIMITS.targets) + " 个"
  } else {
    const seen = new Set<string>()
    for (const target of targets) {
      if (!target.target_id) {
        fieldErrors.targets = "布置对象缺少 ID"
        break
      }
      const key = target.type + ":" + target.target_id
      if (seen.has(key)) {
        fieldErrors.targets = "布置对象不能重复选择"
        break
      }
      seen.add(key)
    }
  }

  const items = draft.items ?? []
  if (items.length < 1) fieldErrors.items = "至少添加 1 个题项"
  else if (items.length > TASK_LIMITS.items) {
    fieldErrors.items = "题项不能超过 " + String(TASK_LIMITS.items) + " 个"
  } else {
    items.forEach((item, index) => {
      const message = validateItem(item, index)
      if (message) itemErrors[index] = message
    })
  }

  const valid = Object.keys(fieldErrors).length === 0 && Object.keys(itemErrors).length === 0
  if (!valid || !start || !due) {
    return { valid: false, fieldErrors, itemErrors, request: null }
  }

  return {
    valid: true,
    fieldErrors,
    itemErrors,
    request: {
      title,
      description: trimText(draft.description),
      start_at: start,
      due_at: due,
      targets: targets.map((target) => ({ type: target.type, target_id: target.target_id })),
      items: items.map((item, index) => buildItemInput(item, index)),
    },
  }
}

/** 单个题项是否可以加入（表单粘贴解析后逐行判断用） */
export const isDraftItemComplete = (item: TaskDraftItem): boolean => validateItem(item, 0) === ""

/** 兼容：给外部提供题目平台白名单判断 */
export { isTaskProblemPlatform }
