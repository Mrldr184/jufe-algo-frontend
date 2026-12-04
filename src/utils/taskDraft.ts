/**
 * 建 / 改任务的表单草稿：三类 item 与 target 的本地结构、提交转换与前端校验。
 *
 * 校验口径与后端 app/core_data/internal/service/task_rules.go 对齐（前端先拦一遍，
 * 后端仍会二次校验；错误文案尽量与后端一致，避免两套说法）。
 */

import type { TaskItemInput, TaskTargetInput } from "./api"
import { TASK_PROBLEM_PLATFORMS, TASK_TARGET_TYPE_LABELS } from "./task"

export type TaskItemDraftType = "problem" | "count" | "manual"

export interface TaskItemDraft {
  /** 本地稳定 key（后端不使用） */
  key: number
  itemType: TaskItemDraftType
  platform: string
  problemKey: string
  problemName: string
  problemUrl: string
  /** 输入框里保留字符串，提交前再转数字 */
  targetCount: string
  manualTitle: string
  manualDesc: string
}

/** 表单里的布置对象（targetName 只用于展示；提交时由 api.ts 归一化掉） */
export interface TaskTargetDraft {
  targetType: string
  targetId: number
  targetName?: string
  /** 前端补充的展示信息（班级没有列表接口时手动输入的名称 / 成员数） */
  members?: number
}

let itemSequence = 0

/** 新建一条任务项草稿（默认平台选 CodeForces，便于直接填题号） */
export const createTaskItemDraft = (itemType: TaskItemDraftType): TaskItemDraft => ({
  key: (itemSequence += 1),
  itemType,
  platform: itemType === "problem" ? "CodeForces" : "",
  problemKey: "",
  problemName: "",
  problemUrl: "",
  targetCount: "",
  manualTitle: "",
  manualDesc: "",
})

/** 详情接口的 items 转表单草稿（编辑任务时回填） */
export const taskItemsToDrafts = (
  items: Array<{
    itemType?: string
    platform?: string
    problemKey?: string
    problemName?: string
    problemUrl?: string
    targetCount?: number
    manualTitle?: string
    manualDesc?: string
  }>,
): TaskItemDraft[] =>
  items.map((item) => {
    const itemType = (String(item.itemType || "problem") as TaskItemDraftType) || "problem"
    return {
      key: (itemSequence += 1),
      itemType,
      platform: String(item.platform || "") || (itemType === "problem" ? "CodeForces" : ""),
      problemKey: String(item.problemKey || ""),
      problemName: String(item.problemName || ""),
      problemUrl: String(item.problemUrl || ""),
      targetCount: item.targetCount ? String(item.targetCount) : "",
      manualTitle: String(item.manualTitle || ""),
      manualDesc: String(item.manualDesc || ""),
    }
  })

/** 草稿 → 后端 TaskItemInput（按 itemType 只提交对应字段） */
export const taskItemDraftToInput = (draft: TaskItemDraft): TaskItemInput => {
  if (draft.itemType === "problem") {
    return {
      itemType: "problem",
      platform: String(draft.platform || "").trim(),
      problemKey: String(draft.problemKey || "").trim(),
      problemName: String(draft.problemName || "").trim(),
      problemUrl: String(draft.problemUrl || "").trim(),
    }
  }
  if (draft.itemType === "count") {
    return { itemType: "count", targetCount: Math.floor(Number(draft.targetCount) || 0) }
  }
  return {
    itemType: "manual",
    manualTitle: String(draft.manualTitle || "").trim(),
    manualDesc: String(draft.manualDesc || "").trim(),
  }
}

/** 草稿 → 后端 target 入参（去掉展示字段） */
export const taskTargetDraftToInput = (draft: TaskTargetDraft): TaskTargetInput => ({
  targetType: String(draft.targetType || ""),
  targetId: Number(draft.targetId) || 0,
})

const isHttpUrl = (value: string): boolean => /^https?:\/\//i.test(value)

/**
 * 校验任务项草稿：返回第一次发现的错误文案；全部合法返回空串。
 * allowManual=false 时出现手动项按越权处理（学生/组长不能建手动项）。
 */
export const validateTaskItemDrafts = (drafts: TaskItemDraft[], allowManual: boolean): string => {
  if (!Array.isArray(drafts) || drafts.length === 0) return "请至少添加一个任务项"
  if (drafts.length > 50) return "任务项不能超过 50 个"
  const seenProblem = new Set<string>()
  for (let index = 0; index < drafts.length; index += 1) {
    const draft = drafts[index]
    if (!draft) return "任务项数据异常"
    const prefix = "第 " + (index + 1) + " 项："
    if (draft.itemType === "problem") {
      const platform = String(draft.platform || "").trim()
      const problemKey = String(draft.problemKey || "").trim()
      if (!platform) return prefix + "指定题必须选择平台"
      if (!(TASK_PROBLEM_PLATFORMS as readonly string[]).includes(platform)) {
        return prefix + "力扣没有完整提交记录，只能用于刷题量或手动项"
      }
      if (!problemKey) return prefix + "指定题必须填写题号"
      if (problemKey.length > 255) return prefix + "题号过长"
      if (String(draft.problemName || "").trim().length > 500) return prefix + "题名过长"
      const problemUrl = String(draft.problemUrl || "").trim()
      if (problemUrl && !isHttpUrl(problemUrl)) return prefix + "题目链接必须以 http(s):// 开头"
      if (problemUrl.length > 1024) return prefix + "题目链接过长"
      const key = platform + "\u0000" + problemKey
      if (seenProblem.has(key)) return prefix + "同一道题不能重复添加"
      seenProblem.add(key)
    } else if (draft.itemType === "count") {
      const targetCount = Math.floor(Number(draft.targetCount) || 0)
      if (!Number.isFinite(targetCount) || targetCount <= 0) return prefix + "刷题量目标必须大于 0"
      if (targetCount > 100000) return prefix + "刷题量目标过大"
    } else if (draft.itemType === "manual") {
      if (!allowManual) return "手动项只能由教师/助教/管理员创建"
      const manualTitle = String(draft.manualTitle || "").trim()
      if (!manualTitle) return prefix + "手动项必须填写标题"
      if (manualTitle.length > 200) return prefix + "手动项标题不能超过 200 字"
      if (String(draft.manualDesc || "").trim().length > 2000) {
        return prefix + "手动项说明不能超过 2000 字"
      }
    } else {
      return prefix + "任务项类型仅支持指定题/刷题量/手动项"
    }
  }
  return ""
}

/** 校验布置对象：至少一个、类型合法、ID 合法、去重后不重复 */
export const validateTaskTargetDrafts = (targets: TaskTargetDraft[]): string => {
  if (!Array.isArray(targets) || targets.length === 0) return "请选择至少一个布置对象"
  if (targets.length > 50) return "布置对象不能超过 50 个"
  const seen = new Set<string>()
  for (const target of targets) {
    const targetType = String(target.targetType || "")
    const targetId = Number(target.targetId) || 0
    if (!(targetType in TASK_TARGET_TYPE_LABELS)) return "布置对象类型仅支持班级/团队/个人"
    if (targetId <= 0) return "布置对象 ID 非法"
    const key = targetType + ":" + targetId
    if (seen.has(key)) return "同一个布置对象不能重复添加"
    seen.add(key)
  }
  return ""
}

/** 校验任务基本信息：标题 / 说明 / 时间窗（与后端 normalizeTaskWindow 一致） */
export const validateTaskBasic = (input: {
  title: string
  description: string
  startAt: number
  dueAt: number
}): string => {
  const title = String(input.title || "").trim()
  if (!title) return "任务标题不能为空"
  if (title.length > 200) return "任务标题不能超过 200 字"
  if (String(input.description || "").trim().length > 5000) return "任务说明不能超过 5000 字"
  const startAt = Number(input.startAt) || 0
  const dueAt = Number(input.dueAt) || 0
  if (startAt <= 0 || dueAt <= 0) return "任务开始/截止时间不能为空"
  if (dueAt <= startAt) return "截止时间必须晚于开始时间"
  if (dueAt - startAt > 366 * 24 * 60 * 60) return "任务时间跨度不能超过 366 天"
  return ""
}
