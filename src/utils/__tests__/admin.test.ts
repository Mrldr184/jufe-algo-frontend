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
  ADMIN_TODO_EVENT,
  ADMIN_ROLE_OPTIONS,
  classTypeLabel,
  emitAdminTodoUpdated,
  formatAdminDate,
  formatAdminDateTime,
  isValidTerm,
  normalizeStudentIdPair,
  onAdminTodoUpdated,
  rosterBatchStatusClass,
  rosterBatchStatusLabel,
  rosterKindLabel,
  studentId10From7,
  studentId7From10,
  sumAdminTodo,
  userStatusClass,
  userStatusLabel,
} = await import("../admin")

describe("后台展示口径与学号规则（F6 / B6）", () => {
  it("班级类型 / 用户状态 / 名单类型 / 批次状态文案与色类", () => {
    expect(classTypeLabel("admin")).toBe("行政班")
    expect(classTypeLabel("elective")).toBe("选班班")
    expect(classTypeLabel("other")).toBe("班级")
    expect(userStatusLabel("active")).toBe("在读")
    expect(userStatusLabel("left")).toBe("离校")
    expect(userStatusLabel("graduated")).toBe("毕业")
    expect(userStatusLabel("disabled")).toBe("禁用")
    expect(userStatusClass("active")).toBe("ok")
    expect(userStatusClass("left")).toBe("wait")
    expect(userStatusClass("disabled")).toBe("bad")
    expect(rosterKindLabel("admin")).toBe("行政班名单")
    expect(rosterKindLabel("elective")).toBe("选班班名单")
    expect(rosterBatchStatusLabel("previewed")).toBe("待确认")
    expect(rosterBatchStatusLabel("committed")).toBe("已导入")
    expect(rosterBatchStatusLabel("failed")).toBe("失败")
    expect(rosterBatchStatusClass("committed")).toBe("ok")
    expect(rosterBatchStatusClass("previewed")).toBe("wait")
    expect(rosterBatchStatusClass("failed")).toBe("bad")
  })

  it("角色筛选选项覆盖 0-3", () => {
    expect(ADMIN_ROLE_OPTIONS.map((item) => item.value)).toEqual(["", "0", "1", "2", "3"])
  })

  it("学期格式与后端 classTermPattern 一致", () => {
    expect(isValidTerm("2026-1")).toBe(true)
    expect(isValidTerm("2026-2")).toBe(true)
    expect(isValidTerm("2026-12")).toBe(true)
    expect(isValidTerm("2026-")).toBe(false)
    expect(isValidTerm("26-1")).toBe(false)
    expect(isValidTerm("2026/1")).toBe(false)
  })

  it("学号 7/10 位映射（R25）", () => {
    expect(studentId10From7("0256853")).toBe("2202506853")
    expect(studentId10From7("0246853")).toBe("2202406853")
    expect(studentId10From7("123")).toBe("")
    expect(studentId7From10("2202506853")).toBe("0256853")
    expect(studentId7From10("2202506853".replace("0", "1"))).toBe("")
    expect(studentId7From10("bad")).toBe("")
  })

  it("学号对归一化：双写、清空、格式与映射规则错误", () => {
    expect(normalizeStudentIdPair("0256853", "")).toEqual({
      studentId7: "0256853",
      studentId10: "2202506853",
      error: "",
    })
    expect(normalizeStudentIdPair("", "2202506853")).toEqual({
      studentId7: "0256853",
      studentId10: "2202506853",
      error: "",
    })
    expect(normalizeStudentIdPair("", "")).toEqual({ studentId7: "", studentId10: "", error: "" })
    expect(normalizeStudentIdPair("123", "").error).toContain("7 位")
    expect(normalizeStudentIdPair("", "123").error).toContain("10 位")
    expect(normalizeStudentIdPair("", "2402506853").error).toContain("映射规则")
  })

  it("时间格式化按北京时间，0 给「—」", () => {
    const seconds = Date.UTC(2026, 0, 2, 0, 30) / 1000 // 北京时间 2026-01-02 08:30
    expect(formatAdminDateTime(seconds)).toBe("2026-01-02 08:30")
    expect(formatAdminDate(seconds)).toBe("2026-01-02")
    expect(formatAdminDateTime(0)).toBe("—")
    expect(formatAdminDate(undefined)).toBe("—")
  })

  it("后台待办 = 文化待审 + 失败导入批次", () => {
    expect(sumAdminTodo(2, 1)).toBe(3)
    expect(sumAdminTodo("4", "2")).toBe(6)
    expect(sumAdminTodo(-1, "bad")).toBe(0)
  })

  it("后台待办事件可广播 / 取消监听", () => {
    dispatched.length = 0
    const handler = vi.fn()
    const stop = onAdminTodoUpdated(handler)
    emitAdminTodoUpdated()
    expect(dispatched).toContain(ADMIN_TODO_EVENT)
    expect(handler).toHaveBeenCalledTimes(1)
    stop()
    emitAdminTodoUpdated()
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
