/**
 * 首页编排：我的数据统计六卡 → 主栏（年度热力图 / 我的提交 / 平台最近比赛）→ 右栏（全站排行榜 / 公告）。
 * 标题由面包屑承担；引导条按 OJ 绑定情况显隐。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { useAuthStore } from "@/shared/stores/auth"
import { shanghaiDateParts } from "@/shared/utils/date"
import HomePage from "@/pages/home/HomePage.vue"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRouter: () => ({ push }) }
})

const USER_ID = "01930000-0000-7000-8000-000000000101"
const CURRENT_YEAR = shanghaiDateParts(new Date()).year
const CARD_IDS = [
  "home-dashboard",
  "home-heatmap",
  "home-submissions",
  "home-contests",
  "home-ranking",
  "home-announcements",
]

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

const overview = () => ({
  user_id: USER_ID,
  career_ac_submits: 1234,
  career_solved_problems: 987,
  today_ac_submits: 23,
  year: {
    ac_submits: 236,
    previous_ac_submits: 200,
    delta: 36,
    delta_percent: 18,
    direction: "UP",
  },
  month: {
    ac_submits: 80,
    previous_ac_submits: 90,
    delta: -10,
    delta_percent: -11.1,
    direction: "DOWN",
  },
  week: { ac_submits: 5, previous_ac_submits: 0, delta: 5, delta_percent: null, direction: "UP" },
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
})

const heatmap = () => ({
  from: CURRENT_YEAR + "-01-01",
  to: CURRENT_YEAR + "-12-31",
  mode: "SUBMIT",
  days: [
    { date: CURRENT_YEAR + "-01-05", submits: 3, ac: null },
    { date: CURRENT_YEAR + "-12-08", submits: 2, ac: null },
  ],
  totals: { submits: 5, ac: null },
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
})

const rankings = () => ({
  items: [
    {
      rank: 1,
      user_id: "01930000-0000-7000-8000-000000000701",
      username: "rank_first",
      name: "榜首同学",
      role: "STUDENT",
      score: 1420,
      week_score: 12,
    },
    {
      rank: 2,
      user_id: USER_ID,
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      score: 987,
      week_score: null,
    },
  ],
  scope: "GLOBAL",
  period: "CAREER",
  generated_at: "2026-12-08T03:00:00Z",
  expires_at: "2026-12-08T04:00:00Z",
  self: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
  first: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
  prev: null,
  next: null,
  last: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
})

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
  http.get("/api/users/:id/statistics/overview", () => HttpResponse.json(overview())),
  http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(heatmap())),
  http.get("/api/rankings", () => HttpResponse.json(rankings())),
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

  it("数据统计、年度热力图、提交、比赛、排行榜、公告按顺序渲染并各自加载", async () => {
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

    await vi.waitFor(() => {
      expect(wrapper.text()).toContain("我的数据统计")
      expect(wrapper.find("[data-testid='home-dashboard-metrics']").exists()).toBe(true)
      expect(wrapper.text()).toContain("置顶公告")
      expect(wrapper.text()).toContain("1900A")
      expect(wrapper.text()).toContain("Codeforces Round 1901")
      expect(wrapper.text()).toContain("榜首同学")
      expect(wrapper.find("[data-testid='heatmap-mode-submit']").exists()).toBe(true)
    })
    expect(wrapper.get("[data-testid='dashboard-career-ac']").text()).toBe("1,234")
    expect(wrapper.get("[data-testid='dashboard-year-ac-delta']").text()).toContain("+18.0%")
    expect(wrapper.get("[data-testid='home-ranking-all']").attributes("href")).toBe("/rank")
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
