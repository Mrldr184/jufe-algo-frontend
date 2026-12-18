/**
 * 成员进度视图纯逻辑：班级筛选、完成度排序与班级统计。
 *
 * 口径：
 * - 班级取成员 class_name，缺失/空白归入「未分班」；全部班级沿用后端 totals，不在这里重算。
 * - 「全部完成人数」只认后端 completed 字段；完成率 = 全部完成人数 / 班级人数 × 100。
 * - 平均完成度 = 班级成员 percent 的算术平均；排序按 percent，并列保持响应原顺序。
 * - 学号只透传后端 staff 响应的 student_id；缺失或空白返回 null，不推测、不占位。
 */
import type { TaskProgressMember } from "./api"

export const ALL_CLASS_FILTER = "__all__"
export const UNASSIGNED_CLASS_FILTER = "__unassigned__"
const CLASS_FILTER_PREFIX = "class:"

export type ProgressSort = "default" | "percent-asc" | "percent-desc"

export const PROGRESS_SORT_OPTIONS: ReadonlyArray<{ value: ProgressSort; label: string }> = [
  { value: "default", label: "默认顺序" },
  { value: "percent-asc", label: "完成度从低到高" },
  { value: "percent-desc", label: "完成度从高到低" },
]

export interface ProgressClassOption {
  value: string
  label: string
}

export interface ProgressClassSummary {
  /** 班级人数 */
  total: number
  /** 全部题项均完成的成员数（completed=true） */
  completed: number
  /** 尚未全部完成的成员数 */
  incomplete: number
  /** 全部完成人数 / 人数 × 100，保留一位小数；无人时为 null */
  completionRate: number | null
  /** 成员完成度 percent 的平均值，保留一位小数；无人时为 null */
  averagePercent: number | null
}

const roundOne = (value: number): number => Math.round(value * 10) / 10

const classNameOf = (member: TaskProgressMember): string => member.class_name?.trim() ?? ""

const percentOf = (member: TaskProgressMember): number => {
  if (Number.isFinite(member.percent)) return member.percent
  if (member.total > 0) return (member.done / member.total) * 100
  return 0
}

/** 姓名展示：name 为空时回退 username（只读后端字段） */
export const progressMemberName = (member: TaskProgressMember): string =>
  member.name?.trim() || member.username?.trim() || ""

/** 学号展示：仅当后端在 staff 响应里给了非空 student_id 才返回，否则 null */
export const progressMemberStudentId = (member: TaskProgressMember): string | null => {
  const value = member.student_id?.trim()
  return value ? value : null
}

/** 成员所属班级的筛选值（同名去空白后归并，无班级统一为「未分班」） */
export const progressClassFilterOf = (member: TaskProgressMember): string => {
  const name = classNameOf(member)
  return name ? CLASS_FILTER_PREFIX + name : UNASSIGNED_CLASS_FILTER
}

/** 班级筛选选项：全部班级 + 去重班级名（按中文排序）+ 有未分班成员时追加「未分班」 */
export const listProgressClassOptions = (
  members: readonly TaskProgressMember[],
): ProgressClassOption[] => {
  const names = new Set<string>()
  let hasUnassigned = false
  for (const member of members) {
    const name = classNameOf(member)
    if (name) names.add(name)
    else hasUnassigned = true
  }
  const options: ProgressClassOption[] = [{ value: ALL_CLASS_FILTER, label: "全部班级" }]
  for (const name of [...names].sort((left, right) => left.localeCompare(right, "zh-CN"))) {
    options.push({ value: CLASS_FILTER_PREFIX + name, label: name })
  }
  if (hasUnassigned) options.push({ value: UNASSIGNED_CLASS_FILTER, label: "未分班" })
  return options
}

/** 当前选择在新成员集合里是否仍有效；失效（切任务/进度变更）一律回到全部班级 */
export const resolveProgressClassFilter = (
  members: readonly TaskProgressMember[],
  selected: string,
): string =>
  listProgressClassOptions(members).some((option) => option.value === selected)
    ? selected
    : ALL_CLASS_FILTER

/** 按班级筛选；全部班级返回全部成员 */
export const filterProgressMembers = (
  members: readonly TaskProgressMember[],
  classFilter: string,
): TaskProgressMember[] => {
  if (classFilter === ALL_CLASS_FILTER) return [...members]
  return members.filter((member) => progressClassFilterOf(member) === classFilter)
}

/** 按完成度排序；默认保持原顺序，并列保持原顺序（不就地修改传入数组） */
export const sortProgressMembers = (
  members: readonly TaskProgressMember[],
  sort: ProgressSort = "default",
): TaskProgressMember[] => {
  if (sort !== "percent-asc" && sort !== "percent-desc") return [...members]
  const direction = sort === "percent-asc" ? 1 : -1
  return members
    .map((member, index) => ({ member, index, percent: percentOf(member) }))
    .sort((left, right) => {
      if (left.percent !== right.percent) return (left.percent - right.percent) * direction
      return left.index - right.index
    })
    .map((entry) => entry.member)
}

/** 对给定成员集合现算汇总：只认成员行数据（不从 task.totals 推算） */
export const summarizeProgressMembers = (
  members: readonly TaskProgressMember[],
): ProgressClassSummary => {
  const total = members.length
  if (total === 0) {
    return { total: 0, completed: 0, incomplete: 0, completionRate: null, averagePercent: null }
  }
  const completed = members.filter((member) => member.completed === true).length
  const percentTotal = members.reduce((sum, member) => sum + percentOf(member), 0)
  return {
    total,
    completed,
    incomplete: total - completed,
    completionRate: roundOne((completed / total) * 100),
    averagePercent: roundOne(percentTotal / total),
  }
}

/** 某班级的现算汇总（先按班级筛选，再从成员行统计） */
export const summarizeProgressClass = (
  members: readonly TaskProgressMember[],
  classFilter: string,
): ProgressClassSummary => summarizeProgressMembers(filterProgressMembers(members, classFilter))
