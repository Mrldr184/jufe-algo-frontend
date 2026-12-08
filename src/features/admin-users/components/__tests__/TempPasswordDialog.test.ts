/**
 * W6-06：一次性临时密码弹窗（只展示一次、关闭即清、复制成功/失败两种提示）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import TempPasswordDialog from "../TempPasswordDialog.vue"

const mountDialog = (password = "changeme") =>
  mount(TempPasswordDialog, {
    attachTo: document.body,
    props: { open: true, password },
  })

const clickButton = (label: string): void => {
  const button = Array.from(document.querySelectorAll("button")).find(
    (item) => item.textContent?.trim() === label,
  )
  expect(button).toBeTruthy()
  button!.dispatchEvent(new MouseEvent("click", { bubbles: true }))
}

describe("临时密码弹窗（W6-06）", () => {
  beforeEach(() => {
    document.body.style.overflow = ""
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true })
  })

  it("展示密码与「只显示一次」提示，点「我已保存」派发 close", async () => {
    const wrapper = mountDialog()
    await nextTick()
    expect(document.body.textContent).toContain("只显示一次")
    expect(document.body.textContent).toContain("该密码仅本次展示")
    const code = document.querySelector("[data-testid='temp-password']")
    expect(code?.textContent?.trim()).toBe("changeme")
    clickButton("我已保存")
    await nextTick()
    expect(wrapper.emitted("close")).toHaveLength(1)
    wrapper.unmount()
  })

  it("剪贴板不可用时给出手动复制提示（不静默失败）", async () => {
    const wrapper = mountDialog()
    await nextTick()
    clickButton("复制密码")
    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("复制失败，请手动选中密码复制"),
    )
    wrapper.unmount()
  })

  it("剪贴板可用时把密码写入剪贴板并提示已复制", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    const wrapper = mountDialog("temp-pass-123")
    await nextTick()
    clickButton("复制密码")
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("已复制到剪贴板"))
    expect(writeText).toHaveBeenCalledWith("temp-pass-123")
    wrapper.unmount()
  })
})
