/**
 * 一次性临时密码弹窗（只展示一次、关闭即清、复制成功/失败两种提示）。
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

const clickButton = (testId: string): void => {
  const button = document.querySelector(`[data-testid="${testId}"]`)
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
    expect(document.querySelector("[data-testid='copy-hint']")).toBeNull()
    const dialog = document.querySelector('[role="dialog"]')
    expect(dialog?.getAttribute("aria-label")?.trim().length).toBeGreaterThan(0)
    expect(
      document.querySelector("[data-testid='temp-password-warning']")?.textContent?.trim().length,
    ).toBeGreaterThan(0)
    const code = document.querySelector("[data-testid='temp-password']")
    expect(code?.textContent?.trim()).toBe("changeme")
    expect(document.querySelector("[data-testid='temp-password-close']")).toBeTruthy()
    clickButton("temp-password-close")
    await nextTick()
    expect(wrapper.emitted("close")).toHaveLength(1)
    wrapper.unmount()
  })

  it("剪贴板不可用时给出手动复制提示（不静默失败）", async () => {
    const wrapper = mountDialog()
    await nextTick()
    clickButton("copy-password")
    const hintNode = () => document.querySelector("[data-testid='copy-hint']")
    const hint = () => hintNode()?.textContent ?? ""
    await vi.waitFor(() => expect(hintNode()?.getAttribute("data-copy-status")).toBe("failed"))
    expect(hint().trim().length).toBeGreaterThan(0)
    expect(hint()).not.toContain("changeme")
    wrapper.unmount()
  })

  it("剪贴板写入被拒绝时降级到手动复制提示", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("permission denied"))
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    const wrapper = mountDialog("temp-pass-456")
    await nextTick()
    clickButton("copy-password")
    const hintNode = () => document.querySelector("[data-testid='copy-hint']")
    const hint = () => hintNode()?.textContent ?? ""
    await vi.waitFor(() => expect(hintNode()?.getAttribute("data-copy-status")).toBe("failed"))
    expect(writeText).toHaveBeenCalledWith("temp-pass-456")
    expect(hint().trim().length).toBeGreaterThan(0)
    expect(hint()).not.toContain("temp-pass-456")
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
    clickButton("copy-password")
    const hintNode = () => document.querySelector("[data-testid='copy-hint']")
    const hint = () => hintNode()?.textContent ?? ""
    await vi.waitFor(() => expect(hintNode()?.getAttribute("data-copy-status")).toBe("ok"))
    expect(writeText).toHaveBeenCalledWith("temp-pass-123")
    expect(hint().trim().length).toBeGreaterThan(0)
    expect(hint()).not.toContain("temp-pass-123")
    wrapper.unmount()
  })
})
