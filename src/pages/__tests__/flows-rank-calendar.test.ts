/**
 * 页面级 MSW 流程：排行榜空页 / 范围下拉取本人班级与团队、比赛页赛历 tab 的平台与阶段筛选。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import RankPage from "@/pages/rank/RankPage.vue"
import ContestsPage from "@/pages/contests/ContestsPage.vue"
import { contestCalendarPage, rankingsPage } from "@/test/msw/handlers"
import { TEAM_A, teamWithRole, teamsPage } from "@/test/msw/teamHandlers"
import { useAuthStore } from "@/shared/stores/auth"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  route: { params: {} as Record<string, string>, query: {} as Record<string, string> },
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    useRoute: () => mocks.route,
    useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  }
})

const mountPage = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const signIn = (): void => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("排行榜流程（页面级 MSW）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.route.query = {}
  })

  it("空页：接口返回 0 行时给空态（不是错误），空态自带的刷新按钮可再次请求", async () => {
    let calls = 0
    server.use(
      http.get("/api/rankings", () => {
        calls += 1
        return HttpResponse.json({ ...rankingsPage(false), items: [] })
      }),
    )
    const wrapper = mountPage(RankPage)
    // 先等首次请求真正落地，再断言空态（避开 onMounted 之前的空态闪现）
    await vi.waitFor(() => expect(calls).toBeGreaterThanOrEqual(1))
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    const emptyRefresh = wrapper.find("[data-testid='empty-refresh-rank']")
    expect(emptyRefresh.exists()).toBe(true)
    const before = calls
    await emptyRefresh.trigger("click")
    await vi.waitFor(() => expect(calls).toBeGreaterThan(before))
    await settle()
    wrapper.unmount()
  })

  it("范围下拉：选「我的团队」后请求带 scope=TEAM + 本队 scope_id，没有手填输入框", async () => {
    signIn()
    const queries: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(rankingsPage(false))
      }),
      http.get("/api/teams", () => HttpResponse.json(teamsPage([teamWithRole(TEAM_A, "LEADER")]))),
    )
    const wrapper = mountPage(RankPage)
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    expect(queries[0]).toContain("scope=GLOBAL")
    expect(queries[0]).not.toContain("scope_id=")

    const scope = wrapper.find("[data-testid='rank-scope']")
    await vi.waitFor(() => expect(scope.findAll("option").length).toBeGreaterThan(1))
    await scope.setValue("TEAM")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("scope=TEAM"))).toBe(true))
    expect(wrapper.find("[data-testid='rank-scope-id']").exists()).toBe(false)
    expect(
      queries.some((q) => q.includes("scope=TEAM") && q.includes("scope_id=" + TEAM_A.id)),
    ).toBe(true)
    await settle()
    wrapper.unmount()
  })
})

describe("比赛页赛历 tab（页面级 MSW）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.route.query = { tab: "calendar" }
    mocks.replace.mockClear()
  })

  it("选平台/阶段分别带 platform、phase 重新请求，并回到第一页", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(contestCalendarPage())
      }),
    )
    const wrapper = mountPage(ContestsPage)
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    expect(wrapper.text()).toContain("Codeforces Round 1901")

    await wrapper.find("[data-testid='calendar-platform-codeforces']").trigger("click")
    await vi.waitFor(() =>
      expect(queries.some((q) => q.includes("platform=CODEFORCES"))).toBe(true),
    )

    await wrapper.find("[data-testid='calendar-phase-upcoming']").trigger("click")
    await vi.waitFor(() =>
      expect(
        queries.some((q) => q.includes("platform=CODEFORCES") && q.includes("phase=UPCOMING")),
      ).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })
})
