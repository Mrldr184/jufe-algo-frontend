import { describe, expect, it, vi } from "vitest"

const listeners = new Map<string, Set<() => void>>()
const dispatched: string[] = []

vi.stubGlobal("window", {
  addEventListener: (type: string, handler: () => void) => {
    if (!listeners.has(type)) listeners.set(type, new Set())
    listeners.get(type)?.add(handler)
  },
  removeEventListener: (type: string, handler: () => void) => {
    listeners.get(type)?.delete(handler)
  },
  dispatchEvent: (event: { type: string }) => {
    dispatched.push(event.type)
    listeners.get(event.type)?.forEach((handler) => handler())
    return true
  },
})

class FakeCustomEvent {
  type: string
  constructor(type: string) {
    this.type = type
  }
}

vi.stubGlobal("CustomEvent", FakeCustomEvent)

const {
  TASK_UPDATED_EVENT,
  canUseManualTaskItems,
  canViewTaskStatsRole,
  defaultTaskDueInput,
  defaultTaskStartInput,
  emitTaskUpdated,
  formatTaskDate,
  formatTaskDateTime,
  formatTaskSyncTime,
  formatTaskTargetLabel,
  onTaskUpdated,
  secondsToShanghaiInput,
  shanghaiInputToSeconds,
  taskItemSourceClass,
  taskItemSourceLabel,
  taskProgressPercent,
  taskStatusClass,
  taskStatusLabel,
  taskTargetKey,
} = await import("../task")

describe("任务展示口径（spec §8）", () => {
  it("任务状态文案与色类：归档优先，其次过期/进行中", () => {
    expect(taskStatusLabel("active")).toBe("进行中")
    expect(taskStatusLabel("active", true)).toBe("已过期")
    expect(taskStatusLabel("archived", true)).toBe("已归档")
    expect(taskStatusClass("active")).toBe("ok")
    expect(taskStatusClass("active", true)).toBe("wait")
    expect(taskStatusClass("archived")).toBe("none")
  })

  it("任务项完成来源文案：自动判定 / 人工确认 / 未完成", () => {
    expect(taskItemSourceLabel(true, "auto")).toBe("自动判定")
    expect(taskItemSourceLabel(true, "manual")).toBe("人工确认")
    expect(taskItemSourceLabel(false, "auto")).toBe("未完成")
    expect(taskItemSourceClass(true, "auto")).toBe("ok")
    expect(taskItemSourceClass(true, "manual")).toBe("wait")
    expect(taskItemSourceClass(false, "manual")).toBe("none")
  })

  it("进度百分比：0 项返回 0，越界收敛到 0-100", () => {
    expect(taskProgressPercent(0, 0)).toBe(0)
    expect(taskProgressPercent(1, 3)).toBe(33)
    expect(taskProgressPercent(3, 3)).toBe(100)
    expect(taskProgressPercent(9, 3)).toBe(100)
    expect(taskProgressPercent(-1, 3)).toBe(0)
  })

  it("对象 key 与展示文案：有名称用名称，否则回退「类型 #id」", () => {
    expect(taskTargetKey({ targetType: "class", targetId: 3 })).toBe("class:3")
    expect(
      formatTaskTargetLabel({ targetType: "class", targetId: 3, targetName: " 软件 2401 " }),
    ).toBe("软件 2401")
    expect(formatTaskTargetLabel({ targetType: "team", targetId: 8 })).toBe("团队 #8")
    expect(formatTaskTargetLabel({ targetType: "user", targetId: 9, targetName: "" })).toBe(
      "个人 #9",
    )
  })

  it("时间格式化按北京时间展示，0 / 非法值给「—」", () => {
    const seconds = Date.UTC(2026, 0, 2, 0, 30) / 1000 // 北京时间 2026-01-02 08:30
    expect(formatTaskDate(seconds)).toBe("2026-01-02")
    expect(formatTaskDateTime(seconds)).toBe("2026-01-02 08:30")
    expect(formatTaskSyncTime(seconds)).toBe("2026-01-02 08:30")
    expect(formatTaskDate(0)).toBe("—")
    expect(formatTaskDateTime("bad")).toBe("—")
    expect(formatTaskSyncTime(undefined)).toBe("—")
  })

  it("datetime-local 与 unix 秒按北京时间互转", () => {
    expect(shanghaiInputToSeconds("2026-01-02T08:30")).toBe(Date.UTC(2026, 0, 2, 0, 30) / 1000)
    expect(secondsToShanghaiInput(Date.UTC(2026, 0, 2, 0, 30) / 1000)).toBe("2026-01-02T08:30")
    expect(shanghaiInputToSeconds("")).toBe(0)
    expect(shanghaiInputToSeconds("bad")).toBe(0)
    expect(secondsToShanghaiInput(0)).toBe("")
  })

  it("默认时间窗：开始=当前整分钟，截止=开始+7 天", () => {
    const start = defaultTaskStartInput()
    expect(start).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    const due = defaultTaskDueInput(start)
    expect(shanghaiInputToSeconds(due) - shanghaiInputToSeconds(start)).toBe(7 * 24 * 60 * 60)
  })

  it("角色能力：教师/助教/管理员可看统计、可建手动项；学生不可", () => {
    expect(canViewTaskStatsRole(2)).toBe(true)
    expect(canViewTaskStatsRole(1)).toBe(true)
    expect(canViewTaskStatsRole(3)).toBe(true)
    expect(canViewTaskStatsRole(0)).toBe(false)
    expect(canUseManualTaskItems(3)).toBe(true)
    expect(canUseManualTaskItems(0)).toBe(false)
  })

  it("任务变更事件可广播 / 取消监听", () => {
    dispatched.length = 0
    const handler = vi.fn()
    const stop = onTaskUpdated(handler)
    emitTaskUpdated()
    expect(dispatched).toContain(TASK_UPDATED_EVENT)
    expect(handler).toHaveBeenCalledTimes(1)
    stop()
    emitTaskUpdated()
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
