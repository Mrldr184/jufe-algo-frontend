import { describe, expect, it, vi } from "vitest"

const dispatched: { type: string; detail: any }[] = []

vi.stubGlobal("window", {
  dispatchEvent: (event: { type: string; detail: any }) => {
    dispatched.push(event)
    return true
  },
})

class FakeCustomEvent {
  type: string
  detail: any
  constructor(type: string, init?: { detail?: any }) {
    this.type = type
    this.detail = init?.detail
  }
}

vi.stubGlobal("CustomEvent", FakeCustomEvent)

const { default: Toast, nextToastId } = await import("../toast")

describe("Toast 自增 id（BIZ-13）", () => {
  it("nextToastId 单调递增", () => {
    const first = nextToastId()
    const second = nextToastId()
    expect(second).toBe(first + 1)
  })

  it("连续触发的 toast 事件 id 不重复（不受同毫秒影响）", () => {
    dispatched.length = 0
    Toast.success("A")
    Toast.success("B")
    expect(dispatched).toHaveLength(2)
    expect(dispatched[0].detail.id).toBeTypeOf("number")
    expect(dispatched[0].detail.id).not.toBe(dispatched[1].detail.id)
    expect(dispatched[1].detail.id).toBe(dispatched[0].detail.id + 1)
    expect(dispatched[0].detail.type).toBe("success")
  })

  it("空消息使用各类型兜底文案", () => {
    dispatched.length = 0
    Toast.info("   ")
    Toast.warn("")
    Toast.error("")
    expect(dispatched.map((item) => item.detail.message)).toEqual(["提示", "请注意", "操作失败"])
  })

  it("stdResponse 按 success 派发正确类型并透传 message", () => {
    dispatched.length = 0
    Toast.stdResponse({ success: false, message: "后端错误", data: null })
    Toast.stdResponse({ success: true, message: "保存成功", data: null })
    expect(dispatched[0].detail).toMatchObject({ type: "error", message: "后端错误" })
    expect(dispatched[1].detail).toMatchObject({ type: "success", message: "保存成功" })
  })
})
