/**
 * 成员进度纯逻辑：班级选项/筛选、完成度排序与班级统计。
 * 口径：完成成员只认 completed；班级统计从成员行现算，不拿任务 totals 误算。
 */
import { describe, expect, it } from "vitest"
import type { TaskProgressMember } from "../api"
import {
  ALL_CLASS_FILTER,
  UNASSIGNED_CLASS_FILTER,
  filterProgressMembers,
  listProgressClassOptions,
  progressClassFilterOf,
  progressMemberName,
  progressMemberStudentId,
  resolveProgressClassFilter,
  sortProgressMembers,
  summarizeProgressClass,
  summarizeProgressMembers,
} from "../progress"

const member = (name: string, overrides: Partial<TaskProgressMember> = {}): TaskProgressMember => ({
  user_id: "user-" + name,
  username: "username-" + name,
  name,
  student_id: null,
  class_name: "计算机 2401 班",
  team_name: null,
  done: 0,
  total: 4,
  percent: 0,
  completed: false,
  items: [],
  ...overrides,
})

describe("成员姓名与学号展示字段", () => {
  it("学号只透传非空 student_id；缺失/空白为 null", () => {
    expect(progressMemberStudentId(member("张三", { student_id: "2202500001" }))).toBe("2202500001")
    expect(progressMemberStudentId(member("李四", { student_id: null }))).toBeNull()
    expect(progressMemberStudentId(member("王五", { student_id: "" }))).toBeNull()
    expect(progressMemberStudentId(member("赵六", { student_id: "   " }))).toBeNull()
    expect(progressMemberStudentId(member("钱七", { student_id: undefined }))).toBeNull()
  })

  it("姓名为空时回退用户名", () => {
    expect(progressMemberName(member("", { username: "s20230002" }))).toBe("s20230002")
    expect(progressMemberName(member("张三", { username: "fallback" }))).toBe("张三")
  })
})

describe("班级筛选", () => {
  const members = [
    member("甲", { class_name: "软件 2402 班" }),
    member("乙", { class_name: "计算机 2401 班" }),
    member("丙", { class_name: " 计算机 2401 班 " }),
    member("丁", { class_name: null }),
    member("戊", { class_name: "   " }),
  ]

  it("选项含全部班级、去重班级名，无班级统一归入未分班", () => {
    const options = listProgressClassOptions(members)
    expect(options[0]).toEqual({ value: ALL_CLASS_FILTER, label: "全部班级" })
    const named = options.filter(
      (option) => option.label !== "全部班级" && option.value !== UNASSIGNED_CLASS_FILTER,
    )
    expect(named.map((option) => option.label)).toEqual(["计算机 2401 班", "软件 2402 班"])
    expect(options[options.length - 1]).toEqual({
      value: UNASSIGNED_CLASS_FILTER,
      label: "未分班",
    })
  })

  it("成员都有班级时不出现未分班选项", () => {
    const options = listProgressClassOptions([member("甲")])
    expect(options.some((option) => option.value === UNASSIGNED_CLASS_FILTER)).toBe(false)
    expect(options).toHaveLength(2)
  })

  it("按班级筛选保留原顺序；全部班级返回全部", () => {
    const classFilter = progressClassFilterOf(members[1]!)
    expect(filterProgressMembers(members, classFilter).map((entry) => entry.name)).toEqual([
      "乙",
      "丙",
    ])
    expect(
      filterProgressMembers(members, UNASSIGNED_CLASS_FILTER).map((entry) => entry.name),
    ).toEqual(["丁", "戊"])
    expect(filterProgressMembers(members, ALL_CLASS_FILTER)).toHaveLength(members.length)
    expect(filterProgressMembers(members, "class:不存在的班")).toEqual([])
  })

  it("原班级在新任务/新进度里不存在时回到全部班级", () => {
    const classFilter = progressClassFilterOf(members[1]!)
    expect(resolveProgressClassFilter(members, classFilter)).toBe(classFilter)
    expect(resolveProgressClassFilter(members, ALL_CLASS_FILTER)).toBe(ALL_CLASS_FILTER)
    expect(resolveProgressClassFilter(members, "class:不存在的班")).toBe(ALL_CLASS_FILTER)
    const nextTask = [member("新同学", { class_name: "网络 2403 班" })]
    expect(resolveProgressClassFilter(nextTask, classFilter)).toBe(ALL_CLASS_FILTER)
    expect(resolveProgressClassFilter([], classFilter)).toBe(ALL_CLASS_FILTER)
  })
})

describe("完成度排序", () => {
  const members = [
    member("甲", { percent: 80, done: 4, total: 5 }),
    member("乙", { percent: 0, done: 0, total: 4 }),
    member("丙", { percent: 50, done: 2, total: 4 }),
    member("丁", { percent: 0, done: 0, total: 4 }),
    member("戊", { percent: 100, done: 4, total: 4, completed: true }),
  ]

  it("低到高把 0% 放最前，高到低把 100% 放最前", () => {
    expect(sortProgressMembers(members, "percent-asc").map((entry) => entry.name)).toEqual([
      "乙",
      "丁",
      "丙",
      "甲",
      "戊",
    ])
    expect(sortProgressMembers(members, "percent-desc").map((entry) => entry.name)).toEqual([
      "戊",
      "甲",
      "丙",
      "乙",
      "丁",
    ])
  })

  it("并列保持响应原顺序；默认顺序与入参无关且不原地修改", () => {
    expect(sortProgressMembers(members, "default").map((entry) => entry.name)).toEqual([
      "甲",
      "乙",
      "丙",
      "丁",
      "戊",
    ])
    expect(members.map((entry) => entry.name)).toEqual(["甲", "乙", "丙", "丁", "戊"])
  })

  it("可与班级筛选叠加，只在班内排序", () => {
    const classFilter = progressClassFilterOf(members[0]!)
    const firstClass = filterProgressMembers(members, classFilter)
    expect(sortProgressMembers(firstClass, "percent-asc")).toHaveLength(firstClass.length)
  })
})

describe("班级汇总", () => {
  const classA = [
    member("甲", { percent: 100, done: 4, total: 4, completed: true }),
    member("乙", { percent: 0, done: 0, total: 4 }),
    member("丙", { percent: 50, done: 2, total: 4 }),
  ]
  const classB = [
    member("丁", { class_name: "软件 2402 班", percent: 100, done: 4, total: 4, completed: true }),
    member("戊", { class_name: "软件 2402 班", percent: 100, done: 4, total: 4, completed: true }),
  ]
  const unassigned = member("己", { class_name: null, percent: 0 })
  const all = [...classA, ...classB, unassigned]

  it("从班级成员现算人数/全部完成/完成率/平均完成度，不拿任务 totals 误算", () => {
    expect(summarizeProgressClass(all, progressClassFilterOf(classA[0]!))).toEqual({
      total: 3,
      completed: 1,
      incomplete: 2,
      completionRate: 33.3,
      averagePercent: 50,
    })
    expect(summarizeProgressMembers(all)).toEqual({
      total: 6,
      completed: 3,
      incomplete: 3,
      completionRate: 50,
      averagePercent: 58.3,
    })
  })

  it("未分班可单独汇总；完成成员只认 completed 字段", () => {
    expect(summarizeProgressClass(all, UNASSIGNED_CLASS_FILTER)).toEqual({
      total: 1,
      completed: 0,
      incomplete: 1,
      completionRate: 0,
      averagePercent: 0,
    })
    const notCompleted = member("百分百但未确认", { percent: 100, completed: false })
    expect(summarizeProgressMembers([notCompleted]).completed).toBe(0)
    expect(summarizeProgressMembers([notCompleted]).incomplete).toBe(1)
  })

  it("空集合不给 0% 假完成率", () => {
    expect(summarizeProgressMembers([])).toEqual({
      total: 0,
      completed: 0,
      incomplete: 0,
      completionRate: null,
      averagePercent: null,
    })
    expect(summarizeProgressClass(all, "class:不存在的班").completionRate).toBeNull()
  })
})
