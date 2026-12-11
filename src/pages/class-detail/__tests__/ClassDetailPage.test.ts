/**
 * W3e-04：班级详情（成功 / 失败 / 权限 / null 语义）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ClassDetailPage from "@/pages/class-detail/ClassDetailPage.vue"
import { ADMIN_CLASS, CLASS_STATS, problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: { id: "01930000-0000-7000-8000-000000000301" } }),
    useRouter: () => ({
      push: routerState.push,
      replace: routerState.replace,
      currentRoute: { value: { name: "ClassDetail" } },
    }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(ClassDetailPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

const signIn = (role: "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN", id: string): void => {
  useAuthStore().setSession({
    user: { id, username: "u", name: "用户", role, student_id: null, avatar_url: "" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const classHandlers = () => [
  http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
  http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
]

describe("班级详情（W3e-04）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.push.mockClear()
    routerState.replace.mockClear()
  })

  it("成功：渲染汇总/成员榜/365 天日序列/本班团队 四段", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.text()).toContain("李四")
    expect(wrapper.text()).toContain("队 A")
    // 页头：末级面包屑即标题
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain("2202 班")
    await settle()
    wrapper.unmount()
  })

  it("成员榜：只给其他普通学生显示发私信，点击带 peer 直达", async () => {
    // 以张三（成员榜第一行）身份查看：自己那一行不显示
    signIn("STUDENT", "01930000-0000-7000-8000-000000000701")
    server.use(...classHandlers())
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const buttons = wrapper.findAll('[data-testid="message-classmate"]')
    expect(buttons.length).toBe(1)
    await buttons[0].trigger("click")
    expect(routerState.push).toHaveBeenCalledWith({
      path: "/messages",
      query: { peer: "01930000-0000-7000-8000-000000000702" },
    })
    await settle()
    wrapper.unmount()
  })

  it("教师看学生列表：不出现发私信，也没有操作列", async () => {
    signIn("TEACHER", "01930000-0000-7000-8000-000000000901")
    server.use(...classHandlers())
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    expect(wrapper.findAll('[data-testid="message-classmate"]').length).toBe(0)
    expect(wrapper.findAll('[data-testid="data-header"]').map((th) => th.text())).not.toContain(
      "操作",
    )
    await settle()
    wrapper.unmount()
  })

  it("null 语义：力扣被排除时给出「今日/本周不含」说明", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    // 等统计真正落地（卡头标题是静态的，不能用它判断加载完成）
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    expect(wrapper.text()).toContain("没有提交流水")
    expect(wrapper.text()).toContain("今日/本周的统计与每日明细不含这些平台")
    expect(wrapper.text()).toContain("力扣")
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () =>
        problemResponse(403, "FORBIDDEN", "无权查看该班级。"),
      ),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("无权查看该班级"))
    expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy()
    await settle()
    wrapper.unmount()
  })

  it("失败：统计 500 → 错误态 + 重试（标题仍可用）", async () => {
    server.use(
      http.get("/api/classes/:id/statistics", () =>
        problemResponse(500, "INTERNAL", "班级统计服务不可用"),
      ),
      http.get("/api/classes/:id", () => HttpResponse.json(ADMIN_CLASS)),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("班级统计服务不可用"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("2202 班")
    await settle()
    wrapper.unmount()
  })
})
