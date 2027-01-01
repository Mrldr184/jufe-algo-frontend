/**
 * 成员进度卡的用户可见行为：成员学号展示、班级筛选与统计、完成度排序、切换后重置。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import TaskProgressTable from "../TaskProgressTable.vue"
import type { Task, TaskProgress, TaskProgressMember } from "../../api"
import { ALL_CLASS_FILTER, UNASSIGNED_CLASS_FILTER } from "../../progress"

const taskOf = (id: string): Task => ({ id, items: [] }) as unknown as Task
const TASK = taskOf("task-1")

const member = (name: string, overrides: Partial<TaskProgressMember> = {}): TaskProgressMember => ({
  user_id: "user-" + name,
  username: "username-" + name,
  name,
  student_id: null,
  class_name: "计算机 2401 班",
  team_name: null,
  done: 0,
  total: 2,
  percent: 0,
  completed: false,
  items: [],
  ...overrides,
})

const progressFor = (
  taskId: string,
  members: TaskProgressMember[],
  totals: TaskProgress["totals"] = { done: 0, total: members.length, percent: 0 },
): TaskProgress => ({
  task_id: taskId,
  status: "ACTIVE",
  totals,
  members,
  from_snapshot: false,
  generated_at: "2026-12-18T02:00:00Z",
})

const mountTable = (task: Task, progress: TaskProgress) =>
  mount(TaskProgressTable, {
    props: { task, progress },
    global: {
      stubs: {
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const visibleNames = (wrapper: ReturnType<typeof mountTable>): string[] =>
  wrapper
    .findAll('[data-testid="task-progress-row"]')
    .map((row) => row.get('[data-testid="task-member-name"]').text())

const chooseValue = async (
  wrapper: ReturnType<typeof mountTable>,
  testId: string,
  value: string,
): Promise<void> => {
  const select = wrapper.get('[data-testid="' + testId + '"]')
  const values = select.findAll("option").map((entry) => entry.attributes("value"))
  const missingReason = testId + " 缺少可选项：" + value
  expect(values, missingReason).toContain(value)
  await select.setValue(value)
}

const selectedValue = (wrapper: ReturnType<typeof mountTable>, testId: string): string => {
  const select = wrapper.get('[data-testid="' + testId + '"]').element as HTMLSelectElement
  return select.value
}

const classFilterOf = (name: string): string => "class:" + name

describe("成员进度卡：姓名与学号", () => {
  it("姓名右侧显示后端学号；无学号/姓名空回退用户名，不显示占位", () => {
    const members = [
      member("张三", { student_id: "2202500001" }),
      member("", { username: "s20230002", student_id: null }),
      member("王五", { student_id: "   " }),
    ]
    const wrapper = mountTable(TASK, progressFor(TASK.id, members))
    const rows = wrapper.findAll('[data-testid="task-progress-row"]')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.get('[data-testid="task-member-name"]').text()).toBe(members[0]!.name)
    expect(rows[0]!.get('[data-testid="task-member-student-id"]').text()).toBe(
      members[0]!.student_id,
    )
    expect(rows[1]!.get('[data-testid="task-member-name"]').text()).toBe(members[1]!.username)
    expect(rows[1]!.find('[data-testid="task-member-student-id"]').exists()).toBe(false)
    expect(rows[2]!.find('[data-testid="task-member-student-id"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="task-member-student-id"]')).toHaveLength(1)
    wrapper.unmount()
  })
})

describe("成员进度卡：主页入口", () => {
  it("成员头像链接到个人主页；user_id 空白时仍显示姓名但不生成链接", () => {
    const named = member("张三")
    const blank = member("李四", { user_id: "   " })
    const members = [named, blank]
    const wrapper = mountTable(TASK, progressFor(TASK.id, members))
    const links = wrapper.findAll('a[href^="/users/"]')
    expect(links).toHaveLength(1)
    expect(links[0]!.attributes("href")).toBe("/users/" + encodeURIComponent(named.user_id))
    expect(links[0]!.attributes("aria-label")).toContain(named.name)
    expect(visibleNames(wrapper)).toEqual([named.name, blank.name])
    wrapper.unmount()
  })
})

describe("成员进度卡：班级筛选与统计", () => {
  const classA = "计算机 2401 班"
  const classB = "软件 2402 班"
  const members = [
    member("甲", { class_name: classA, percent: 0, done: 0, total: 4 }),
    member("乙", { class_name: classB, percent: 100, done: 4, total: 4, completed: true }),
    member("丙", { class_name: classA, percent: 100, done: 4, total: 4, completed: true }),
    member("丁", { class_name: null, percent: 0, done: 0, total: 4 }),
    member("戊", { class_name: classA, percent: 50, done: 2, total: 4 }),
    member("己", { class_name: classB, percent: 100, done: 4, total: 4, completed: true }),
  ]
  const totals = { done: 3, total: 6, percent: 50 }

  it("选中班级只显示该班成员，并现算人数/全部完成/完成率/平均完成度；全部班级保留 totals", async () => {
    const wrapper = mountTable(TASK, progressFor(TASK.id, members, totals))
    expect(wrapper.text()).toContain("3/6")
    expect(visibleNames(wrapper)).toEqual(members.map((entry) => entry.name))
    expect(wrapper.find('[data-testid="task-class-summary"]').exists()).toBe(false)

    await chooseValue(wrapper, "task-class-filter", classFilterOf(classA))
    expect(visibleNames(wrapper)).toEqual(
      members.filter((entry) => entry.class_name === classA).map((entry) => entry.name),
    )
    expect(wrapper.get('[data-testid="task-class-total"]').text()).toBe("3")
    expect(wrapper.get('[data-testid="task-class-completed"]').text()).toBe("1")
    expect(wrapper.get('[data-testid="task-class-incomplete"]').text()).toBe("2")
    expect(wrapper.get('[data-testid="task-class-rate"]').text()).toBe("33.3%")
    expect(wrapper.get('[data-testid="task-class-average"]').text()).toBe("50.0%")
    // 任务整体 totals 不受班级筛选影响
    expect(wrapper.text()).toContain("3/6")

    await chooseValue(wrapper, "task-class-filter", UNASSIGNED_CLASS_FILTER)
    expect(visibleNames(wrapper)).toEqual(
      members.filter((entry) => entry.class_name === null).map((entry) => entry.name),
    )
    expect(wrapper.get('[data-testid="task-class-total"]').text()).toBe("1")
    expect(wrapper.get('[data-testid="task-class-completed"]').text()).toBe("0")
    expect(wrapper.get('[data-testid="task-class-rate"]').text()).toBe("0.0%")

    await chooseValue(wrapper, "task-class-filter", ALL_CLASS_FILTER)
    expect(visibleNames(wrapper)).toEqual(members.map((entry) => entry.name))
    expect(wrapper.find('[data-testid="task-class-summary"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("班级筛选与完成度排序可叠加，只在班内排序", async () => {
    const classAMembers = members.filter((entry) => entry.class_name === classA)
    const ascending = [...classAMembers].sort((left, right) => left.percent - right.percent)
    const descending = [...classAMembers].sort((left, right) => right.percent - left.percent)
    const wrapper = mountTable(TASK, progressFor(TASK.id, members, totals))
    await chooseValue(wrapper, "task-class-filter", classFilterOf(classA))
    await chooseValue(wrapper, "task-progress-sort", "percent-asc")
    expect(visibleNames(wrapper)).toEqual(ascending.map((entry) => entry.name))
    await chooseValue(wrapper, "task-progress-sort", "percent-desc")
    expect(visibleNames(wrapper)).toEqual(descending.map((entry) => entry.name))
    wrapper.unmount()
  })
})

describe("成员进度卡：完成度排序", () => {
  it("低到高把 0% 放最前，并列保持原顺序；高到低反转；默认恢复原顺序", async () => {
    const members = [
      member("甲", { percent: 80, done: 4, total: 5 }),
      member("乙", { percent: 0, done: 0, total: 4 }),
      member("丙", { percent: 50, done: 2, total: 4 }),
      member("丁", { percent: 0, done: 0, total: 4 }),
      member("戊", { percent: 100, done: 4, total: 4, completed: true }),
    ]
    const ascending = [...members].sort((left, right) => left.percent - right.percent)
    const descending = [...members].sort((left, right) => right.percent - left.percent)
    const wrapper = mountTable(TASK, progressFor(TASK.id, members))
    expect(visibleNames(wrapper)).toEqual(members.map((entry) => entry.name))
    await chooseValue(wrapper, "task-progress-sort", "percent-asc")
    expect(visibleNames(wrapper)).toEqual(ascending.map((entry) => entry.name))
    await chooseValue(wrapper, "task-progress-sort", "percent-desc")
    expect(visibleNames(wrapper)).toEqual(descending.map((entry) => entry.name))
    await chooseValue(wrapper, "task-progress-sort", "default")
    expect(visibleNames(wrapper)).toEqual(members.map((entry) => entry.name))
    wrapper.unmount()
  })
})

describe("成员进度卡：切换任务与进度更新", () => {
  it("切任务重置筛选与排序；同任务进度刷新时保留仍有效的班级，失效则回到全部", async () => {
    const taskA = taskOf("task-a")
    const taskB = taskOf("task-b")
    const classA = "计算机 2401 班"
    const classB = "软件 2402 班"
    const classC = "网络 2403 班"
    const membersA = [
      member("甲", { class_name: classA, percent: 50 }),
      member("乙", { class_name: classB, percent: 100, completed: true }),
    ]
    const wrapper = mountTable(taskA, progressFor(taskA.id, membersA))
    await chooseValue(wrapper, "task-class-filter", classFilterOf(classB))
    await chooseValue(wrapper, "task-progress-sort", "percent-asc")
    expect(visibleNames(wrapper)).toEqual([membersA[1]!.name])

    // 同一任务进度更新：原班级仍存在，筛选与排序保持
    const updatedA = [
      member("甲", { class_name: classA, percent: 100, completed: true }),
      member("乙", { class_name: classB, percent: 50 }),
    ]
    await wrapper.setProps({
      progress: progressFor(taskA.id, updatedA),
    })
    expect(visibleNames(wrapper)).toEqual([updatedA[1]!.name])
    expect(selectedValue(wrapper, "task-class-filter")).toBe(classFilterOf(classB))
    expect(wrapper.get('[data-testid="task-class-total"]').text()).toBe("1")

    // 切换到新任务（组件实例复用）：旧班级与排序都重置为默认
    const membersB = [
      member("丙", { class_name: classC, percent: 80 }),
      member("丁", { class_name: classC, percent: 20 }),
    ]
    await wrapper.setProps({ task: taskB, progress: progressFor(taskB.id, membersB) })
    expect(selectedValue(wrapper, "task-class-filter")).toBe(ALL_CLASS_FILTER)
    expect(selectedValue(wrapper, "task-progress-sort")).toBe("default")
    expect(visibleNames(wrapper)).toEqual(membersB.map((entry) => entry.name))
    expect(wrapper.find('[data-testid="task-class-summary"]').exists()).toBe(false)

    // 同任务 progress 变更去掉当前班级：回到全部班级，不显示空表
    await chooseValue(wrapper, "task-class-filter", classFilterOf(classC))
    expect(visibleNames(wrapper)).toEqual(membersB.map((entry) => entry.name))
    const onlyMember = member("戊", { class_name: classA })
    await wrapper.setProps({
      progress: progressFor(taskB.id, [onlyMember]),
    })
    expect(visibleNames(wrapper)).toEqual([onlyMember.name])
    expect(selectedValue(wrapper, "task-class-filter")).toBe(ALL_CLASS_FILTER)
    expect(wrapper.find('[data-testid="task-class-summary"]').exists()).toBe(false)
    expect(
      (wrapper.get('[data-testid="task-class-filter"]').element as HTMLSelectElement).value,
    ).toBe(ALL_CLASS_FILTER)
    wrapper.unmount()
  })
})

describe("成员进度卡：刷新加载态", () => {
  it("已有成员时刷新保留旧内容并标 aria-busy；无旧数据才显示加载态", async () => {
    const first = member("甲", { student_id: "2202500001" })
    const second = member("乙")
    const wrapper = mountTable(TASK, progressFor(TASK.id, [first, second]))
    await wrapper.setProps({ loading: true })
    expect(visibleNames(wrapper)).toEqual([first.name, second.name])
    expect(wrapper.get('[data-testid="task-member-student-id"]').text()).toBe(first.student_id)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="table-scroll"]').attributes("aria-busy")).toBe("true")
    await wrapper.setProps({ loading: false })
    expect(wrapper.get('[data-testid="table-scroll"]').attributes("aria-busy")).toBeUndefined()
    wrapper.unmount()

    const empty = mount(TaskProgressTable, {
      props: { task: TASK, progress: null, loading: true },
    })
    expect(empty.find('[data-testid="loading-state"]').exists()).toBe(true)
    empty.unmount()
  })
})
