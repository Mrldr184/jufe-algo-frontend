/**
 * 登录表单（成功/失败/校验 三类）。
 * MSW 拦截 /api/auth/session；失败提示必须用 problem.detail。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountWithPinia } from "@/test/helpers"
import LoginForm from "../LoginForm.vue"
import { PROBLEM_401, SESSION_PAYLOAD, json } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    currentRoute: { value: { name: "Login" } },
  })
})

const mountForm = () =>
  mountWithPinia(LoginForm, { stubs: { RouterLink: { template: "<a><slot /></a>" } } })

const fill = async (wrapper: ReturnType<typeof mountForm>, username: string, password: string) => {
  await wrapper.find('input[name="username"]').setValue(username)
  await wrapper.find('input[name="password"]').setValue(password)
}

describe("登录表单（W2-16）", () => {
  beforeEach(() => {
    createTestPinia()
  })

  it("成功：提交合法凭证后派发 success 事件", async () => {
    server.use(http.post("/api/auth/session", () => json(SESSION_PAYLOAD)))
    const wrapper = mountForm()
    await fill(wrapper, "s20230001", "correct-horse-battery-staple")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.emitted("success")).toHaveLength(1))
  })

  it("失败：401 problem.detail 作为错误提示（不笼统写「操作失败」）", async () => {
    server.use(
      http.post("/api/auth/session", () =>
        json(PROBLEM_401, {
          status: 401,
          headers: { "content-type": "application/problem+json" },
        }),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, "s20230001", "wrong-password")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => {
      expect(wrapper.text()).toContain(PROBLEM_401.detail)
    })
    expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true)
    expect(wrapper.emitted("success")).toBeUndefined()
  })

  it("记住我：默认勾选 → remember=true；取消勾选 → remember=false", async () => {
    const bodies: Array<Record<string, unknown>> = []
    server.use(
      http.post("/api/auth/session", async ({ request }) => {
        bodies.push((await request.json()) as Record<string, unknown>)
        return json(SESSION_PAYLOAD)
      }),
    )
    const wrapper = mountForm()
    await fill(wrapper, "s20230001", "correct-horse-battery-staple")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(bodies).toHaveLength(1))
    expect(bodies[0]).toMatchObject({ remember: true })

    await wrapper.find('input[name="remember"]').setValue(false)
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(bodies).toHaveLength(2))
    expect(bodies[1]).toMatchObject({ remember: false })
    expect(wrapper.emitted("success")).toHaveLength(2)
  })

  it("校验：用户名/密码为空时不发请求、就地提示", async () => {
    const wrapper = mountForm()
    await wrapper.find("form").trigger("submit")
    for (const name of ["username", "password"]) {
      expect(wrapper.get('input[name="' + name + '"]').attributes("aria-invalid")).toBe("true")
    }
    const errors = wrapper.findAll('[data-testid="field-error"]')
    expect(errors).toHaveLength(2)
    expect(errors.every((node) => node.text().trim().length > 0)).toBe(true)
  })
})
