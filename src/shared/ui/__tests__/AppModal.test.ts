/**
 * W6-06：AppModal 交互契约（Teleport 到 body）：标题/插槽、× 关闭、Esc、遮罩、body 锁滚动。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import AppModal from "@/shared/ui/AppModal.vue"

const dialog = (): HTMLElement | null => document.querySelector('[role="dialog"]')

const mountModal = (props: Record<string, unknown> = {}) =>
  mount(AppModal, {
    attachTo: document.body,
    props: { open: true, title: "合并班级", subtitle: "只迁成员关系", ...props },
    slots: {
      default: "<p class='body-text'>弹窗正文</p>",
      footer: "<button data-testid='footer-ok'>确认</button>",
    },
  })

describe("AppModal（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("open 时渲染 role=dialog + 标题 + 正文/底部插槽；open=false 时完全不渲染", async () => {
    const wrapper = mountModal()
    await nextTick()
    expect(dialog()).toBeTruthy()
    expect(dialog()?.getAttribute("aria-label")).toBe("合并班级")
    expect(document.body.textContent).toContain("只迁成员关系")
    expect(document.body.textContent).toContain("弹窗正文")
    expect(document.querySelector("[data-testid='footer-ok']")).toBeTruthy()

    await wrapper.setProps({ open: false })
    await nextTick()
    expect(dialog()).toBeNull()
    wrapper.unmount()
  })

  it("右上角关闭按钮派发 close；打开时锁 body 滚动、关闭后恢复", async () => {
    const wrapper = mountModal()
    await nextTick()
    expect(document.body.style.overflow).toBe("hidden")

    const close = document.querySelector('button[aria-label="关闭"]') as HTMLButtonElement
    expect(close).toBeTruthy()
    close.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("close")).toHaveLength(1)

    await wrapper.setProps({ open: false })
    await nextTick()
    expect(document.body.style.overflow).toBe("")
    wrapper.unmount()
  })

  it("Esc 关闭；关闭弹窗后 Esc 不再派发 close（监听已解绑）", async () => {
    const wrapper = mountModal()
    await nextTick()
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await nextTick()
    expect(wrapper.emitted("close")).toHaveLength(1)

    await wrapper.setProps({ open: false })
    await nextTick()
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))
    await nextTick()
    expect(wrapper.emitted("close")).toHaveLength(1)
    wrapper.unmount()
  })

  it("点遮罩关闭，点弹窗内部不关闭", async () => {
    const wrapper = mountModal()
    await nextTick()
    const mask = document.querySelector(".modal-mask") as HTMLElement
    const panel = document.querySelector(".modal") as HTMLElement
    panel.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("close")).toBeUndefined()

    mask.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("close")).toHaveLength(1)
    wrapper.unmount()
  })

  it("close-on-backdrop=false 时点遮罩不关闭；空标题也不崩", async () => {
    const wrapper = mountModal({ closeOnBackdrop: false, subtitle: "" })
    await nextTick()
    const mask = document.querySelector(".modal-mask") as HTMLElement
    mask.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("close")).toBeUndefined()
    wrapper.unmount()
  })
})
