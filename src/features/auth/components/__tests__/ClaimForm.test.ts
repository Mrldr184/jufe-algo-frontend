/**
 * 学生认领表单（成功/失败/校验 三类 + 7→10 位归一）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountWithPinia } from "@/test/helpers"
import ClaimForm from "../ClaimForm.vue"
import { CLAIMED_USER, problemResponse, json } from "@/test/msw/handlers"

const replace = vi.hoisted(() => vi.fn())
vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    replace,
    currentRoute: { value: { name: "Register" } },
  })
})

const mountForm = () =>
  mountWithPinia(ClaimForm, { stubs: { RouterLink: { template: "<a><slot /></a>" } } })

const fill = async (wrapper: ReturnType<typeof mountForm>, values: Record<string, string>) => {
  for (const [name, value] of Object.entries(values)) {
    await wrapper.find('input[name="' + name + '"]').setValue(value)
  }
}

const VALID = {
  student_no: "0256853",
  name: "张三",
  username: "s20230001",
  password: "correct-horse-battery-staple",
  confirm: "correct-horse-battery-staple",
}

describe("学生认领表单（W2-16）", () => {
  beforeEach(() => {
    createTestPinia()
    replace.mockClear()
  })

  it("成功：7 位学号归一为 10 位提交，终点跳登录页", async () => {
    let submitted: Record<string, unknown> | null = null
    server.use(
      http.post("/api/auth/claim-registrations", async ({ request }) => {
        submitted = (await request.json()) as Record<string, unknown>
        return json(CLAIMED_USER, { status: 201 })
      }),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(replace).toHaveBeenCalled())
    expect(submitted?.student_id).toBe("2202506853")
    expect(replace.mock.calls[0]?.[0]).toMatchObject({ path: "/login" })
  })

  it("失败 404（学号不在名单）：引导核对名单/联系班助，不回显后端 detail", async () => {
    const rawDetail = "名单中未找到该学号的原始报错"
    server.use(
      http.post("/api/auth/claim-registrations", () =>
        problemResponse(404, "NOT_FOUND", rawDetail),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = wrapper.get('[data-testid="error-state"]')
    const title = errorState.find("b").text().trim()
    expect(errorState.attributes("data-guide-step")).toBe("check-roster")
    expect(title.length).toBeGreaterThan(0)
    expect(errorState.text().trim().length).toBeGreaterThan(title.length)
    expect(errorState.text()).not.toContain(rawDetail)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(replace).not.toHaveBeenCalled()
  })

  it("失败 422（姓名与名单不一致）：引导核对姓名写法，不用 404 的名单指引", async () => {
    const rawDetail = "姓名与名单不一致的原始报错"
    server.use(
      http.post("/api/auth/claim-registrations", () =>
        problemResponse(422, "UNPROCESSABLE", rawDetail),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = wrapper.get('[data-testid="error-state"]')
    const title = errorState.find("b").text().trim()
    expect(errorState.attributes("data-guide-step")).toBe("check-name")
    expect(errorState.attributes("data-guide-step")).not.toBe("check-roster")
    expect(title.length).toBeGreaterThan(0)
    expect(errorState.text().trim().length).toBeGreaterThan(title.length)
    expect(errorState.text()).not.toContain("班助")
    expect(errorState.text()).not.toContain(rawDetail)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(replace).not.toHaveBeenCalled()
  })

  it("失败 400（参数不合规）：给出字段提示，不落到通用重试文案", async () => {
    const rawDetail = "学号必须是 10 位数字的原始报错"
    server.use(
      http.post("/api/auth/claim-registrations", () =>
        problemResponse(400, "INVALID_ARGUMENT", rawDetail),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = wrapper.get('[data-testid="error-state"]')
    const title = errorState.find("b").text().trim()
    expect(errorState.attributes("data-guide-step")).toBe("fix-fields")
    expect(title.length).toBeGreaterThan(0)
    expect(errorState.text().trim().length).toBeGreaterThan(title.length)
    expect(errorState.text()).not.toContain(rawDetail)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(replace).not.toHaveBeenCalled()
  })

  it("失败 409（学号或用户名已被占用）：引导核对已认领账号，不用名单指引", async () => {
    const rawDetail = "学号或用户名已被占用的原始报错"
    server.use(
      http.post("/api/auth/claim-registrations", () =>
        problemResponse(409, "ALREADY_EXISTS", rawDetail),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = wrapper.get('[data-testid="error-state"]')
    const title = errorState.find("b").text().trim()
    expect(errorState.attributes("data-guide-step")).toBe("check-account")
    expect(errorState.attributes("data-guide-step")).not.toBe("check-roster")
    expect(title.length).toBeGreaterThan(0)
    expect(errorState.text().trim().length).toBeGreaterThan(title.length)
    expect(errorState.text()).not.toContain(rawDetail)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain("认领成功")
    expect(replace).not.toHaveBeenCalled()
  })

  it("失败 500（未预期错误）：落到通用重试指引，不借用名单/姓名/字段分支", async () => {
    const rawDetail = "服务内部错误的原始报错"
    server.use(
      http.post("/api/auth/claim-registrations", () => problemResponse(500, "INTERNAL", rawDetail)),
    )
    const wrapper = mountForm()
    await fill(wrapper, VALID)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = wrapper.get('[data-testid="error-state"]')
    const title = errorState.find("b").text().trim()
    expect(errorState.attributes("data-guide-step")).toBe("retry")
    expect(errorState.attributes("data-guide-step")).not.toBe("check-roster")
    expect(title.length).toBeGreaterThan(0)
    expect(errorState.text().trim().length).toBeGreaterThan(title.length)
    expect(errorState.text()).not.toContain(rawDetail)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(replace).not.toHaveBeenCalled()
  })

  it("文案：学号口径只说 7/10 位都可以，密码给出「至少 10 位」规则", () => {
    const wrapper = mountForm()
    const studentLabel =
      wrapper.get('input[name="student_no"]').element.closest("label")?.textContent?.trim() ?? ""
    const passwordLabel =
      wrapper.get('input[name="password"]').element.closest("label")?.textContent?.trim() ?? ""
    expect(studentLabel).toMatch(/7/)
    expect(studentLabel).toMatch(/10/)
    expect(passwordLabel).toMatch(/10/)
  })

  it("校验：密码短于 10 位 / 两次不一致 / 学号非法 都就地拦截", async () => {
    const wrapper = mountForm()
    await fill(wrapper, {
      student_no: "123",
      name: "",
      username: "ab",
      password: "short",
      confirm: "different",
    })
    await wrapper.find("form").trigger("submit")
    for (const name of ["student_no", "name", "username", "password", "confirm"]) {
      expect(wrapper.get('input[name="' + name + '"]').attributes("aria-invalid")).toBe("true")
    }
    expect(wrapper.findAll('[data-testid="field-error"]')).toHaveLength(5)
    expect(replace).not.toHaveBeenCalled()
  })

  it("教师入口指向 /register?tab=teacher（不再指向不存在的 /register/teacher）", () => {
    const wrapper = mountWithPinia(ClaimForm, {
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a :data-to="to"><slot /></a>',
        },
      },
    })
    const targets = wrapper.findAll("a[data-to]").map((link) => link.attributes("data-to"))
    expect(targets).toContain("/register?tab=teacher")
    expect(targets).not.toContain("/register/teacher")
  })
})
