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
  TEAM_MAX_MEMBERS,
  TEAM_UPDATED_EVENT,
  emitTeamUpdated,
  formatTeamDate,
  formatTeamDateTime,
  onTeamUpdated,
  teamApplicationStatusClass,
  teamApplicationStatusLabel,
  teamMyStatusClass,
  teamMyStatusLabel,
} = await import("../team")

describe("团队展示口径（spec §7）", () => {
  it("含队长上限固定 10 人", () => {
    expect(TEAM_MAX_MEMBERS).toBe(10)
  })

  it("我的加入状态文案与徽章色", () => {
    expect(teamMyStatusLabel("leader")).toBe("组长")
    expect(teamMyStatusLabel("member")).toBe("已加入")
    expect(teamMyStatusLabel("applied")).toBe("待审批")
    expect(teamMyStatusLabel("none")).toBe("未加入")
    expect(teamMyStatusLabel(undefined)).toBe("未加入")

    expect(teamMyStatusClass("leader")).toBe("ok")
    expect(teamMyStatusClass("member")).toBe("ok")
    expect(teamMyStatusClass("applied")).toBe("wait")
    expect(teamMyStatusClass("none")).toBe("none")
  })

  it("申请状态文案与徽章色（待审批 / 通过 / 拒绝 / 取消）", () => {
    expect(teamApplicationStatusLabel("pending")).toBe("待审批")
    expect(teamApplicationStatusLabel("approved")).toBe("已通过")
    expect(teamApplicationStatusLabel("rejected")).toBe("已拒绝")
    expect(teamApplicationStatusLabel("cancelled")).toBe("已取消")
    expect(teamApplicationStatusLabel("other")).toBe("未知状态")

    expect(teamApplicationStatusClass("pending")).toBe("wait")
    expect(teamApplicationStatusClass("approved")).toBe("ok")
    expect(teamApplicationStatusClass("rejected")).toBe("bad")
    expect(teamApplicationStatusClass("cancelled")).toBe("none")
  })

  it("时间格式化按北京时间展示，0 / 非法值给「—」", () => {
    const seconds = Date.UTC(2026, 0, 2, 0, 30) / 1000 // 北京时间 2026-01-02 08:30
    expect(formatTeamDate(seconds)).toBe("2026-01-02")
    expect(formatTeamDateTime(seconds)).toBe("2026-01-02 08:30")
    expect(formatTeamDate(0)).toBe("—")
    expect(formatTeamDate("bad")).toBe("—")
    expect(formatTeamDateTime(undefined)).toBe("—")
  })

  it("团队变更事件可广播 / 取消监听", () => {
    dispatched.length = 0
    const handler = vi.fn()
    const stop = onTeamUpdated(handler)
    emitTeamUpdated()
    expect(dispatched).toContain(TEAM_UPDATED_EVENT)
    expect(handler).toHaveBeenCalledTimes(1)
    stop()
    emitTeamUpdated()
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
