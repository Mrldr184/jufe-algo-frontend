/**
 * 登录表单（成功/失败/校验 三类）。
 * MSW 拦截 /api/auth/session；失败提示必须用 problem.detail。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountWithPinia } from "@/test/helpers"
import LoginForm from "../LoginForm.vue"
import { PROBLEM_401, SESSION_PAYLOAD, json, problemResponse } from "@/test/msw/handlers"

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
    const errorState = wrapper.get('[data-testid="error-state"]')
    expect(errorState.attributes("data-error-kind")).toBe("login-failed")
    expect(errorState.find("b").text().trim().length).toBeGreaterThan(0)
    expect(errorState.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(wrapper.emitted("success")).toBeUndefined()
  })

  it("失败：429 限流错误标题与结构区分普通登录失败", async () => {
    const limitedDetail = "尝试次数过多，请 5 分钟后再试。"
    let limited = false
    server.use(
      http.post("/api/auth/session", () =>
        limited
          ? problemResponse(429, "RATE_LIMITED", limitedDetail)
          : problemResponse(401, "UNAUTHENTICATED", PROBLEM_401.detail),
      ),
    )
    const wrapper = mountForm()
    await fill(wrapper, "s20230001", "wrong-password")
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    const errorState = () => wrapper.get('[data-testid="error-state"]')
    const ordinaryTitle = errorState().find("b").text().trim()
    expect(errorState().attributes("data-error-kind")).toBe("login-failed")
    limited = true
    await wrapper.find("form").trigger("submit")
    await vi.waitFor(() => expect(errorState().text()).toContain(limitedDetail))
    expect(errorState().attributes("data-error-kind")).toBe("rate-limited")
    expect(errorState().attributes("data-error-kind")).not.toBe("login-failed")
    expect(errorState().find("b").text().trim()).not.toBe(ordinaryTitle)
    expect(errorState().find('[data-testid="error-retry"]').exists()).toBe(true)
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
      const input = wrapper.get('input[name="' + name + '"]')
      expect(input.attributes("aria-invalid")).toBe("true")
      const error = wrapper.get('[data-testid="field-error"][data-field="' + name + '"]')
      expect(error.text().trim().length).toBeGreaterThan(0)
      expect(input.element.closest("label")?.contains(error.element)).toBe(true)
    }
    const errors = wrapper.findAll('[data-testid="field-error"]')
    expect(errors).toHaveLength(2)
    expect(errors.every((node) => node.text().trim().length > 0)).toBe(true)
  })
})
