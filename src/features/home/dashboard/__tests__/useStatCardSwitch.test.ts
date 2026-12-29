/** 单卡切换 composable：timer 边界、取消、键盘、触屏与作用域销毁。 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { effectScope, ref } from "vue"
import { HOVER_HIDE_DELAY_MS, HOVER_SHOW_DELAY_MS, useStatCardSwitch } from "../useStatCardSwitch"

const setup = (canSwitch = true) => {
  const scope = effectScope()
  const root = ref<HTMLElement | null>(null)
  let api!: ReturnType<typeof useStatCardSwitch>
  scope.run(() => {
    api = useStatCardSwitch(() => canSwitch, root)
  })
  return { scope, root, ...api }
}

const enter = (api: ReturnType<typeof useStatCardSwitch>, type = "mouse") =>
  api.onPointerEnter(new PointerEvent("pointerenter", { pointerType: type }))
const leave = (api: ReturnType<typeof useStatCardSwitch>, type = "mouse") =>
  api.onPointerLeave(new PointerEvent("pointerleave", { pointerType: type }))
const tap = (api: ReturnType<typeof useStatCardSwitch>) =>
  api.onPointerUp(new PointerEvent("pointerup", { pointerType: "touch" }))
const key = (api: ReturnType<typeof useStatCardSwitch>, k: string) =>
  api.onKeydown(new KeyboardEvent("keydown", { key: k, cancelable: true }))

describe("useStatCardSwitch", () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it("默认 AC；hover 80ms 进提交、120ms 回 AC，进入前离开会取消 timer", () => {
    const api = setup()
    expect(HOVER_SHOW_DELAY_MS).toBe(80)
    expect(HOVER_HIDE_DELAY_MS).toBe(120)
    expect(api.showing.value).toBe(false)
    enter(api)
    vi.advanceTimersByTime(79)
    expect(api.showing.value).toBe(false)
    vi.advanceTimersByTime(1)
    expect(api.showing.value).toBe(true)
    leave(api)
    vi.advanceTimersByTime(119)
    expect(api.showing.value).toBe(true)
    vi.advanceTimersByTime(1)
    expect(api.showing.value).toBe(false)

    enter(api)
    vi.advanceTimersByTime(40)
    leave(api)
    vi.advanceTimersByTime(200)
    expect(api.showing.value).toBe(false)
    api.scope.stop()
  })

  it("快速离开再进入会取消旧 timer，保持在提交态", () => {
    const api = setup()
    enter(api)
    vi.advanceTimersByTime(80)
    leave(api)
    vi.advanceTimersByTime(60)
    enter(api)
    vi.advanceTimersByTime(300)
    expect(api.showing.value).toBe(true)
    leave(api)
    vi.advanceTimersByTime(120)
    expect(api.showing.value).toBe(false)
    api.scope.stop()
  })

  it("focus 立即显示、blur 恢复；Enter / Space 钉住，Escape 回 AC", () => {
    const api = setup()
    api.onFocus()
    expect(api.showing.value).toBe(true)
    api.onBlur()
    expect(api.showing.value).toBe(false)

    api.onFocus()
    key(api, "Enter")
    api.onBlur()
    expect(api.showing.value).toBe(true)
    api.onFocus()
    key(api, "Enter")
    expect(api.showing.value).toBe(false)
    key(api, " ")
    expect(api.showing.value).toBe(true)
    key(api, "Escape")
    expect(api.showing.value).toBe(false)
    api.scope.stop()
  })

  it("触屏：pointerenter 不触发，tap 开关并钉住；blur 后仍钉住", () => {
    const api = setup()
    enter(api, "touch")
    vi.advanceTimersByTime(300)
    expect(api.showing.value).toBe(false)
    tap(api)
    expect(api.showing.value).toBe(true)
    api.onBlur()
    expect(api.showing.value).toBe(true)
    tap(api)
    expect(api.showing.value).toBe(false)
    tap(api)
    key(api, "Escape")
    expect(api.showing.value).toBe(false)
    api.scope.stop()
  })

  it("canSwitch 为 false 时所有输入都是空操作；作用域销毁清掉未触发的 timer", () => {
    const disabled = setup(false)
    enter(disabled)
    vi.advanceTimersByTime(300)
    disabled.onFocus()
    key(disabled, "Enter")
    expect(disabled.showing.value).toBe(false)
    disabled.scope.stop()

    const api = setup()
    enter(api)
    expect(vi.getTimerCount()).toBe(1)
    api.scope.stop()
    expect(vi.getTimerCount()).toBe(0)
    vi.advanceTimersByTime(500)
    expect(api.showing.value).toBe(false)
  })
})
