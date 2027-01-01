/**
 * AppModal 交互契约（Teleport 到 body）：标题/插槽、× 关闭、Esc、遮罩、body 锁滚动。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import AppModal from "@/shared/ui/AppModal.vue"

const dialog = (): HTMLElement | null => document.querySelector('[role="dialog"]')

const TITLE = "合并班级"
const SUBTITLE = "只迁成员关系"
const BODY = "弹窗正文"
const FOOTER_TEXT = "确认"

const mountModal = (props: Record<string, unknown> = {}) =>
  mount(AppModal, {
    attachTo: document.body,
    props: { open: true, title: TITLE, subtitle: SUBTITLE, ...props },
    slots: {
      default: `<p class='body-text'>${BODY}</p>`,
      footer: `<button data-testid='footer-ok'>${FOOTER_TEXT}</button>`,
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
    expect(dialog()?.getAttribute("aria-label")).toBe(TITLE)
    expect(document.body.textContent).toContain(SUBTITLE)
    expect(document.body.textContent).toContain(BODY)
    expect(document.querySelector("[data-testid='footer-ok']")?.textContent).toBe(FOOTER_TEXT)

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

  it("open 后焦点进入对话框", async () => {
    const wrapper = mountModal()
    await nextTick()
    expect(dialog()?.contains(document.activeElement)).toBe(true)
    wrapper.unmount()
  })

  it("焦点在最后一个可聚焦元素上按 Tab 回到第一个", async () => {
    const wrapper = mountModal()
    await nextTick()
    const buttons = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"] button'))
    const first = buttons[0]!
    const last = buttons[buttons.length - 1]!
    last.focus()
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true }),
    )
    expect(document.activeElement).toBe(first)
    wrapper.unmount()
  })

  it("关闭后焦点回到打开前的元素", async () => {
    const opener = document.createElement("button")
    document.body.appendChild(opener)
    opener.focus()
    const wrapper = mountModal({ open: false })
    await nextTick()
    await wrapper.setProps({ open: true })
    await nextTick()
    await wrapper.setProps({ open: false })
    await nextTick()
    expect(document.activeElement).toBe(opener)
    wrapper.unmount()
    opener.remove()
  })
})
