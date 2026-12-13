/**
 * W6-06 页面级 MSW 流程：登录 401/429/成功落地、学生认领 409/422、教师邀请码 409。
 * 只走 MSW handlers（src/test/msw/handlers.ts），不碰真实网络。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import LoginPage from "@/pages/login/LoginPage.vue"
import RegisterPage from "@/pages/register/RegisterPage.vue"
import { problemResponse, SESSION_PAYLOAD } from "@/test/msw/handlers"

const replace = vi.fn()
const push = vi.fn()

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    useRoute: () => ({ query: {}, params: {}, meta: {} }),
    useRouter: () => ({ push, replace }),
  }
})

const mountPage = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: { stubs: { "font-awesome-icon": true } },
  })

const fill = async (
  wrapper: ReturnType<typeof mountPage>,
  values: Record<string, string>,
): Promise<void> => {
  for (const [name, value] of Object.entries(values)) {
    const input = wrapper.find('input[name="' + name + '"]')
    expect(input.exists()).toBe(true)
    await input.setValue(value)
  }
}

const submit = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await wrapper.find("form").trigger("submit")
}

const LOGIN = { username: "s20230001", password: "correct-horse-battery-staple" }
const CLAIM = {
  student_no: "0256853",
  name: "张三",
  username: "s20230001",
  password: "correct-horse-battery-staple",
  confirm: "correct-horse-battery-staple",
}

describe("登录流程（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("登录失败 401：展示后端 detail（不笼统写「操作失败」），不跳转", async () => {
    server.use(
      http.post("/api/auth/session", () =>
        problemResponse(401, "UNAUTHENTICATED", "用户名或密码错误。"),
      ),
    )
    const wrapper = mountPage(LoginPage)
    await fill(wrapper, LOGIN)
    await submit(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain("用户名或密码错误"))
    expect(wrapper.text()).toContain("登录失败")
    expect(replace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("登录限流 429：标题变「登录过于频繁」，提示稍后再试，不跳转", async () => {
    server.use(
      http.post("/api/auth/session", () =>
        problemResponse(429, "RATE_LIMITED", "尝试次数过多，请 5 分钟后再试。"),
      ),
    )
    const wrapper = mountPage(LoginPage)
    await fill(wrapper, LOGIN)
    await submit(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain("登录过于频繁"))
    expect(wrapper.text()).toContain("尝试次数过多，请 5 分钟后再试")
    expect(replace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("登录成功：会话写入 store 后按角色落地首页（学生 → /）", async () => {
    server.use(http.post("/api/auth/session", () => HttpResponse.json(SESSION_PAYLOAD)))
    const wrapper = mountPage(LoginPage)
    await fill(wrapper, LOGIN)
    await submit(wrapper)
    await vi.waitFor(() => expect(replace).toHaveBeenCalledTimes(1))
    expect(replace.mock.calls[0]?.[0]).toBe("/")
    wrapper.unmount()
  })
})

describe("学生认领流程（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("认领 409（学号/用户名已被占用）：引导登录或联系管理员，停在注册页", async () => {
    server.use(
      http.post("/api/auth/claim-registrations", () =>
        problemResponse(409, "ALREADY_EXISTS", "该学号已被认领，请联系管理员。"),
      ),
    )
    const wrapper = mountPage(RegisterPage)
    await fill(wrapper, CLAIM)
    await submit(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain("已被占用"))
    const text = wrapper.text()
    expect(text).toContain("登录")
    expect(text).not.toContain("该学号已被认领，请联系管理员")
    expect(replace).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("认领 422（学号与姓名不匹配）：引导核对姓名，不回显 detail，不进入登录页", async () => {
    server.use(
      http.post("/api/auth/claim-registrations", () =>
        problemResponse(422, "UNPROCESSABLE", "学号与姓名不匹配，请核对教务名单。"),
      ),
    )
    const wrapper = mountPage(RegisterPage)
    await fill(wrapper, CLAIM)
    await submit(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain("核对姓名"))
    expect(wrapper.text()).not.toContain("学号与姓名不匹配，请核对教务名单")
    expect(replace).not.toHaveBeenCalled()
    wrapper.unmount()
  })
})

describe("教师邀请码注册流程（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    replace.mockClear()
  })

  it("邀请码已被使用 409：切到教师 Tab 后提交，展示 detail 且不跳转", async () => {
    server.use(
      http.post("/api/auth/teacher-registrations", () =>
        problemResponse(409, "ALREADY_EXISTS", "邀请码已被使用。"),
      ),
    )
    const wrapper = mountPage(RegisterPage)
    const teacherTab = wrapper
      .findAll("button")
      .find((button) => button.text().includes("教师邀请码"))
    expect(teacherTab).toBeTruthy()
    await teacherTab!.trigger("click")
    await fill(wrapper, {
      invite_code: "invite-abc",
      username: "t20230001",
      name: "李老师",
      password: "correct-horse-battery-staple",
      confirm: "correct-horse-battery-staple",
    })
    await submit(wrapper)
    await vi.waitFor(() => expect(wrapper.text()).toContain("邀请码已被使用"))
    // Tab 以 ?tab= 为单一真相源，点 Tab 本身会 replace 一次 query；这里只要求没有跳登录页
    expect(replace.mock.calls.map((call) => call[0])).not.toContainEqual(
      expect.objectContaining({ path: "/login" }),
    )
    expect(
      replace.mock.calls.every((call) => !String(call[0]?.path ?? "").startsWith("/login")),
    ).toBe(true)
    wrapper.unmount()
  })
})
