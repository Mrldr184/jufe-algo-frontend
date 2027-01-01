import { afterEach, describe, expect, it, vi } from "vitest"
import { defineComponent, h, nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { LOADING_REVEAL_DELAY_MS, useDelayedLoading } from "@/shared/composables/useDelayedLoading"

const Probe = defineComponent({
  setup() {
    const { revealed } = useDelayedLoading()
    return () =>
      h("div", { "data-testid": "delayed-probe" }, revealed.value ? "revealed" : "waiting")
  },
})

describe("useDelayedLoading", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("阈值集中定义为 300ms：挂载后未到点不揭示，到点后才揭示", async () => {
    vi.useFakeTimers()
    expect(LOADING_REVEAL_DELAY_MS).toBe(300)
    const wrapper = mount(Probe)
    expect(wrapper.text()).toBe("waiting")

    await vi.advanceTimersByTimeAsync(LOADING_REVEAL_DELAY_MS - 1)
    await nextTick()
    expect(wrapper.text()).toBe("waiting")

    await vi.advanceTimersByTimeAsync(1)
    await nextTick()
    expect(wrapper.text()).toBe("revealed")
    wrapper.unmount()
  })

  it("阈值内卸载会清理定时器，不再向已卸载组件写入状态", async () => {
    vi.useFakeTimers()
    const clearSpy = vi.spyOn(globalThis, "clearTimeout")
    const wrapper = mount(Probe)
    await vi.advanceTimersByTimeAsync(100)
    await nextTick()
    expect(wrapper.text()).toBe("waiting")
    wrapper.unmount()
    expect(clearSpy).toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(LOADING_REVEAL_DELAY_MS * 2)
    expect(vi.getTimerCount()).toBe(0)
  })
})
