/**
 * 任务域常量与展示口径（唯一真相源）。
 *
 * 《任务》 / R-W4-12：标题 1..200；时间窗 due>start 且跨度 ≤366 天；
 * items ≤50、targets ≤50；COUNT 1..10000；粘贴解析 ≤20 行/次。
 * 平台键名一律走 shared/utils/platform 的 platformLabelOf，不在页面手写映射。
 */
import type {
  ClassType,
  Task,
  TaskItem,
  TaskItemType,
  TaskStatus,
  TaskTarget,
  TaskTargetType,
} from "./api"
import { OJ_PLATFORM_CODES, platformLabelOf, type OjPlatformCode } from "@/shared/utils/platform"
import { userRoleLabel } from "@/shared/utils/role"

export const TASK_LIMITS = {
  title: 200,
  description: 2000,
  targets: 50,
  items: 50,
  targetCount: 10000,
  pasteLines: 20,
  spanDays: 366,
  problemKey: 128,
  problemName: 200,
  problemUrl: 512,
  manualTitle: 200,
  manualDesc: 2000,
} as const

/** PROBLEM 题项允许的平台：目录里除力扣外的 5 个（有完整流水/指定题能力）；顺序跟随目录 */
export type TaskProblemPlatform = Exclude<OjPlatformCode, "LEETCODE">

export const TASK_PROBLEM_PLATFORMS: readonly TaskProblemPlatform[] = OJ_PLATFORM_CODES.filter(
  (code): code is TaskProblemPlatform => code !== "LEETCODE",
)

const PROBLEM_PLATFORM_SET = new Set<string>(TASK_PROBLEM_PLATFORMS)

export const isTaskProblemPlatform = (value: unknown): value is TaskProblemPlatform =>
  typeof value === "string" && PROBLEM_PLATFORM_SET.has(value)

export const TASK_STATUS_TEXT: Record<TaskStatus, string> = {
  ACTIVE: "进行中",
  ARCHIVED: "已归档",
}

export const TASK_STATUS_TONE: Record<TaskStatus, "ok" | "none"> = {
  ACTIVE: "ok",
  ARCHIVED: "none",
}

export const TASK_TARGET_TYPE_TEXT: Record<TaskTargetType, string> = {
  CLASS: "班级",
  TEAM: "团队",
  USER: "个人",
}

/**
 * 布置对象里班级的分段顺序与标题：行政班在前、选课班在后。
 * 段内顺序沿用后端（按班级名排序），不在前端重排。
 */
export const TASK_CLASS_GROUPS: ReadonlyArray<{ type: ClassType; title: string }> = [
  { type: "ADMIN", title: "行政班" },
  { type: "ELECTIVE", title: "选课班" },
]

export const TASK_ITEM_TYPE_TEXT: Record<TaskItemType, string> = {
  PROBLEM: "指定题",
  COUNT: "计题数",
  MANUAL: "人工题",
}

export const TASK_SCOPE_OPTIONS = [
  { value: "all", label: "全部可见" },
  { value: "created", label: "我创建的" },
  { value: "class", label: "我班" },
  { value: "team", label: "我队" },
  { value: "personal", label: "个人" },
] as const

export type TaskScope = (typeof TASK_SCOPE_OPTIONS)[number]["value"]

/** 任务对象上限（契约 targets ≤50） */
export const TASK_TARGET_LIMIT = TASK_LIMITS.targets

export const taskStatusText = (status: TaskStatus | string | null | undefined): string =>
  TASK_STATUS_TEXT[(status ?? "") as TaskStatus] ?? (status || "未知")

export const taskStatusTone = (status: TaskStatus | string | null | undefined): "ok" | "none" =>
  TASK_STATUS_TONE[(status ?? "") as TaskStatus] ?? "none"

/** 创建者优先显示后端解析的姓名；姓名缺失才回退自己/角色+短 ID。 */
export const taskCreatorLabel = (
  task: Pick<Task, "creator_id" | "creator_role" | "creator_name">,
  currentUserId?: string | null,
): string => {
  const name = typeof task.creator_name === "string" ? task.creator_name.trim() : ""
  if (name) return name
  if (task.creator_id === currentUserId) return "我"
  return userRoleLabel(task.creator_role) + " · " + task.creator_id.slice(0, 8)
}

/** 题项的一句话展示（统计/详情/矩阵列头共用） */
export const taskItemLabel = (item: TaskItem): string => {
  switch (item.type) {
    case "PROBLEM": {
      const platform = platformLabelOf(item.platform)
      const key = item.problem_key || ""
      const name = item.problem_name ? " " + item.problem_name : ""
      return (platform ? platform + " " : "") + key + name
    }
    case "COUNT":
      return "窗口内 AC ≥ " + String(item.target_count ?? 0) + " 题"
    case "MANUAL":
      return item.manual_title || "人工题"
    default:
      return "题项"
  }
}

/** 对象展示：班级/团队/个人名 */
export const taskTargetLabel = (target: TaskTarget): string => target.name || target.target_id

/** 多个对象合并展示（超过 3 个显示 +N，完整值放 title） */
export const taskTargetsText = (targets: TaskTarget[] | null | undefined): string => {
  const list = targets ?? []
  if (!list.length) return "—"
  const names = list.map(taskTargetLabel)
  if (names.length <= 3) return names.join("、")
  return names.slice(0, 3).join("、") + " 等 " + String(names.length) + " 个对象"
}

/** 对象全量文本（title 属性用） */
export const taskTargetsTitle = (targets: TaskTarget[] | null | undefined): string =>
  (targets ?? [])
    .map((target) => TASK_TARGET_TYPE_TEXT[target.type] + "·" + taskTargetLabel(target))
    .join("；")

/** 是否已过期（只对 ACTIVE 有意义；过期不隐藏、可补操作 —— 《任务》） */
export const isTaskExpired = (task: Task, nowMs: number = Date.now()): boolean => {
  if (task.status !== "ACTIVE") return false
  const due = new Date(task.due_at).getTime()
  return Number.isFinite(due) && due < nowMs
}

/** 我的完成状态文案（my_completed 为 null = 我不是该任务成员） */
export const myCompletionText = (task: Task): string => {
  if (task.my_completed === true) return "已完成"
  if (task.my_completed === false) return "未完成"
  return "未参与"
}

export const myCompletionTone = (task: Task): "ok" | "wait" | "none" => {
  if (task.my_completed === true) return "ok"
  if (task.my_completed === false) return "wait"
  return "none"
}
