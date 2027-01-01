/**
 * ToastNotification 监听全局 show-toast 事件并渲染/自动消失。
 */
import { afterEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import ToastNotification from "@/shared/ui/ToastNotification.vue"

const pushToast = (detail: Record<string, unknown>): void => {
  window.dispatchEvent(new CustomEvent("show-toast", { detail }))
}

const tick = async (): Promise<void> => {
  await nextTick()
  await Promise.resolve()
}

describe("ToastNotification（W6-06）", () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it("收到 show-toast 后渲染文案并标出 type", async () => {
    const message = "已保存"
    const wrapper = mount(ToastNotification, { attachTo: document.body })
    pushToast({ id: 1, message, type: "success", duration: 5000 })
    await tick()
    const toast = wrapper.find('[data-testid="toast"]')
    expect(toast.exists()).toBe(true)
    expect(toast.text()).toBe(message)
    expect(toast.attributes("data-type")).toBe("success")
    wrapper.unmount()
  })

  it("duration 到点后自动移除（不会永久停留在页面上）", async () => {
    vi.useFakeTimers()
    const wrapper = mount(ToastNotification, { attachTo: document.body })
    pushToast({ id: 2, message: "已入队", type: "info", duration: 1000 })
    await tick()
    expect(wrapper.findAll('[data-testid="toast"]')).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1000)
    await tick()
    expect(wrapper.findAll('[data-testid="toast"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("同毫秒连续两条（不同 id）都保留，不被去重吞掉", async () => {
    const first = "第一条"
    const second = "第二条"
    const wrapper = mount(ToastNotification, { attachTo: document.body })
    pushToast({ id: 7, message: first })
    pushToast({ id: 8, message: second })
    await tick()
    expect(wrapper.findAll('[data-testid="toast"]')).toHaveLength(2)
    expect(wrapper.text()).toContain(first)
    expect(wrapper.text()).toContain(second)
    wrapper.unmount()
  })

  it("卸载后不再响应全局事件（不残留 toast 容器）", async () => {
    const wrapper = mount(ToastNotification, { attachTo: document.body })
    wrapper.unmount()
    pushToast({ id: 9, message: "卸载后的消息" })
    await tick()
    expect(document.querySelector('[data-testid="toast"]')).toBeNull()
  })
})
