/**
 * 首页编排：四张卡按数组顺序渲染（仪表盘 → 公告 → 我的提交 → 平台最近比赛），
 * 标题由面包屑承担；引导条按 OJ 绑定情况显隐。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useAuthStore } from "@/shared/stores/auth"
import HomePage from "@/pages/home/HomePage.vue"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRouter: () => ({ push }) }
})

const USER_ID = "01930000-0000-7000-8000-000000000101"
const CARD_IDS = ["home-dashboard", "home-announcements", "home-submissions", "home-contests"]

const seed = (): void => {
  useAuthStore().setSession({
    user: {
      id: USER_ID,
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const bulletins = {
  items: [
    {
      id: "01930000-0000-7000-8000-000000000901",
      title: "置顶公告",
      is_pinned: true,
      author_id: "01930000-0000-7000-8000-000000000102",
      author_name: "李老师",
      created_at: "2026-12-08T02:00:00Z",
      updated_at: "2026-12-08T02:00:00Z",
    },
  ],
  self: "/api/bulletins?limit=3",
  first: "/api/bulletins?limit=3",
  prev: null,
  next: null,
  last: "/api/bulletins?limit=3",
}

const submissions = {
  items: [
    {
      id: "01930000-0000-7000-8000-000000001201",
      user_id: USER_ID,
      platform: "CODEFORCES",
      problem_key: "1900A",
      problem_name: "测试题 A",
      verdict: "AC",
      language: "GNU C++17",
      submitted_at: "2026-12-08T02:00:00Z",
    },
  ],
  availability: { history_available: true, excluded_platforms: [] },
  self: "/api/submissions?limit=5",
  first: "/api/submissions?limit=5",
  prev: null,
  next: null,
  last: "/api/submissions?limit=5",
}

const homeHandlers = () => [
  http.get("/api/bulletins", () => HttpResponse.json(bulletins)),
  http.get("/api/submissions", () => HttpResponse.json(submissions)),
]

const mountPage = () =>
  mount(HomePage, {
    attachTo: document.body,
    global: {
      stubs: {
        RouterLink: {
          props: ["to"],
          template: '<a :href="String(to)" v-bind="$attrs"><slot /></a>',
        },
      },
    },
  })

describe("首页编排", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    localStorage.clear()
    push.mockClear()
  })

  it("四张卡按 仪表盘 → 公告 → 我的提交 → 平台最近比赛 的顺序渲染，数据各自加载", async () => {
    seed()
    server.use(...homeHandlers())
    const wrapper = mountPage()

    expect(wrapper.get('[data-testid="crumb-current"]').text()).toBe("主页")
    // 面包屑即标题：同一文案只出现一次
    expect(wrapper.text().split("主页").length - 1).toBe(1)

    const order = wrapper
      .findAll("[data-testid]")
      .map((element) => element.attributes("data-testid"))
      .filter((id): id is string => Boolean(id) && CARD_IDS.includes(id!))
    expect(order).toEqual(CARD_IDS)

    await vi.waitFor(() => expect(wrapper.text()).toContain("置顶公告"))
    expect(wrapper.text()).toContain("1900A")
    expect(wrapper.text()).toContain("Codeforces Round 1901")
    expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("无绑定 OJ 时顶部显示引导条并跳 /me/oj", async () => {
    seed()
    server.use(
      ...homeHandlers(),
      http.get("/api/oj-accounts", () => HttpResponse.json({ items: [] })),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find("[data-testid='home-onboarding']").exists()).toBe(true),
    )
    expect(wrapper.text()).toContain("绑定 OJ")
    await wrapper.find("[data-testid='home-onboarding-bind']").trigger("click")
    expect(push).toHaveBeenCalledWith("/me/oj")
    wrapper.unmount()
  })
})
