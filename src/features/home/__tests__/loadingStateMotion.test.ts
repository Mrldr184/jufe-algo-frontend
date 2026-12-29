/**
 * LoadingState 揭示状态的公开行为：动画只在 300ms 揭示后运行（暂停/运行规则见 motion-stability.css）。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { LOADING_REVEAL_DELAY_MS } from "@/shared/composables/useDelayedLoading"
import LoadingState from "@/shared/ui/states/LoadingState.vue"

describe("LoadingState 动效揭示状态", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("揭示前不标记已揭示（动画保持暂停），到 300ms 才进入已揭示状态（恢复运行动画）", async () => {
    vi.useFakeTimers()
    const wrapper = mount(LoadingState, { props: { title: "加载中" } })
    const root = wrapper.get('[data-testid="loading-state"]')
    expect(root.classes()).not.toContain("is-revealed")

    await vi.advanceTimersByTimeAsync(LOADING_REVEAL_DELAY_MS - 1)
    await nextTick()
    expect(root.classes()).not.toContain("is-revealed")

    await vi.advanceTimersByTimeAsync(1)
    await nextTick()
    expect(root.classes()).toContain("is-revealed")
    wrapper.unmount()
  })
})
