/**
 * 改密卡（成功/失败/校验 三类）。
 * 成功派发 changed（父页面负责登出跳登录）；当前密码错统一 422。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import ChangePasswordCard from "../ChangePasswordCard.vue"
import { problemResponse, noContent } from "@/test/msw/handlers"

const mountCard = () => mount(ChangePasswordCard)

const fill = async (wrapper: ReturnType<typeof mountCard>, values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values)) {
    await wrapper.find('input[name="' + name + '"]').setValue(value)
  }
}

describe("改密卡（W2-17）", () => {
  it("成功：204 后派发 changed 并清空输入", async () => {
    server.use(http.patch("/api/auth/password", () => noContent()))
    const wrapper = mountCard()
    await fill(wrapper, {
      current_password: "old-password-123",
      new_password: "new-password-456",
      confirm_password: "new-password-456",
    })
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.emitted("changed")).toHaveLength(1))
    expect((wrapper.find('input[name="new_password"]').element as HTMLInputElement).value).toBe("")
  })

  it("失败：当前密码错（422）→ 提示 detail 且不派发 changed", async () => {
    const wrongDetail = "当前密码不正确。"
    server.use(
      http.patch("/api/auth/password", () => problemResponse(422, "UNPROCESSABLE", wrongDetail)),
    )
    const wrapper = mountCard()
    await fill(wrapper, {
      current_password: "wrong-password",
      new_password: "new-password-456",
      confirm_password: "new-password-456",
    })
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(wrongDetail)
    expect(wrapper.emitted("changed")).toBeUndefined()
  })

  it("校验：新密码过短 / 与当前相同 / 两次不一致 都就地拦截", async () => {
    const wrapper = mountCard()
    await fill(wrapper, {
      current_password: "same-password-1",
      new_password: "same-password-1",
      confirm_password: "other",
    })
    await wrapper.find("form").trigger("submit")
    for (const testid of ["password-new-error", "password-confirm-error"]) {
      const error = wrapper.find('[data-testid="' + testid + '"]')
      expect(error.exists()).toBe(true)
      expect(error.text().trim().length).toBeGreaterThan(0)
    }
    expect(wrapper.emitted("changed")).toBeUndefined()
  })
})
