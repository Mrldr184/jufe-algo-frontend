/**
 * W6-06：ConfirmDialog（危险操作二次确认）文案、按钮与 busy 态。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"

const mountDialog = (props: Record<string, unknown> = {}) =>
  mount(ConfirmDialog, {
    attachTo: document.body,
    props: {
      open: true,
      title: "解绑 OJ 账号",
      message: "解绑会删除历史数据，无法恢复。",
      confirmText: "确认解绑",
      ...props,
    },
  })

const byTestId = (id: string): HTMLButtonElement | null =>
  document.querySelector("[data-testid='" + id + "']") as HTMLButtonElement | null

describe("ConfirmDialog（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
  })

  it("渲染标题/正文/自定义确认文案，确认派发 confirm", async () => {
    const wrapper = mountDialog({ danger: true })
    await nextTick()
    expect(document.body.textContent).toContain("解绑 OJ 账号")
    expect(document.body.textContent).toContain("解绑会删除历史数据")
    const ok = byTestId("confirm-ok")!
    expect(ok.textContent?.trim()).toBe("确认解绑")
    expect(ok.className).toContain("app-button-danger")
    ok.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("confirm")).toHaveLength(1)
    wrapper.unmount()
  })

  it("取消按钮和右上角 × 都派发 cancel（不误触 confirm）", async () => {
    const wrapper = mountDialog()
    await nextTick()
    byTestId("confirm-cancel")!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("cancel")).toHaveLength(1)

    const close = document.querySelector('button[aria-label="关闭"]') as HTMLButtonElement
    close.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("cancel")).toHaveLength(2)
    expect(wrapper.emitted("confirm")).toBeUndefined()
    wrapper.unmount()
  })

  it("busy：按钮显示「处理中…」并禁用，点确认/遮罩都不动作", async () => {
    const wrapper = mountDialog({ busy: true })
    await nextTick()
    const ok = byTestId("confirm-ok")!
    const cancel = byTestId("confirm-cancel")!
    expect(ok.textContent?.trim()).toBe("处理中…")
    expect(ok.disabled).toBe(true)
    expect(cancel.disabled).toBe(true)

    ok.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    const mask = document.querySelector(".modal-mask") as HTMLElement
    mask.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    await nextTick()
    expect(wrapper.emitted("confirm")).toBeUndefined()
    expect(wrapper.emitted("cancel")).toBeUndefined()
    wrapper.unmount()
  })
})
