/**
 * 教师邀请码注册（成功/失败/校验 三类）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountWithPinia } from "@/test/helpers"
import TeacherRegisterForm from "../TeacherRegisterForm.vue"
import { TEACHER_USER, problemResponse, json } from "@/test/msw/handlers"

const replace = vi.hoisted(() => vi.fn())
vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    replace,
    currentRoute: { value: { name: "Register" } },
  })
})

const mountForm = () =>
  mountWithPinia(TeacherRegisterForm, {
    stubs: { RouterLink: { template: "<a><slot /></a>" } },
  })

const fill = async (wrapper: ReturnType<typeof mountForm>, values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values)) {
    await wrapper.find('input[name="' + name + '"]').setValue(value)
  }
}

const VALID = {
  invite_code: "invite-abc",
  username: "t20230001",
  name: "李老师",
  password: "correct-horse-battery-staple",
  confirm: "correct-horse-battery-staple",
}

describe("教师注册表单（W2-16）", () => {
  beforeEach(() => {
    createTestPinia()
  })

  it("成功：提交邀请码后跳登录页", async () => {
    replace.mockClear()
    server.use(
      http.post("/api/auth/teacher-registrations", () => json(TEACHER_USER, { status: 201 })),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(replace).toHaveBeenCalled())
    expect(replace.mock.calls[0]?.[0]).toMatchObject({ path: "/login" })
  })

  it("失败：邀请码无效 → 展示 problem.detail", async () => {
    replace.mockClear()
    const detail = "邀请码无效或已使用。"
    server.use(
      http.post("/api/auth/teacher-registrations", () =>
        problemResponse(400, "INVALID_ARGUMENT", detail),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = wrapper.get('[data-testid="error-state"]')
    expect(errorState.find("b").text().trim().length).toBeGreaterThan(0)
    expect(errorState.text()).toContain(detail)
    expect(replace).not.toHaveBeenCalled()
  })

  it("校验：缺邀请码/用户名非法/密码过短都就地拦截", async () => {
    const wrapper = mountForm()
    await fill(wrapper, {
      invite_code: "",
      username: "a",
      name: "",
      password: "short",
      confirm: "nope",
    })
    await wrapper.find("form").trigger("submit")
    const errors = wrapper.findAll('[data-testid="field-error"]')
    expect(errors).toHaveLength(5)
    expect(errors.every((node) => node.text().trim().length > 0)).toBe(true)
    for (const field of ["invite_code", "username", "name", "password", "confirm"]) {
      const input = wrapper.get('input[name="' + field + '"]')
      const error = wrapper.get('[data-testid="field-error"][data-field="' + field + '"]')
      expect(error.text().trim().length).toBeGreaterThan(0)
      expect(input.element.closest("label")?.contains(error.element)).toBe(true)
    }
  })
})
