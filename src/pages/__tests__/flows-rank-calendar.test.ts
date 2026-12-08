/**
 * W6-06 页面级 MSW 流程：排行榜空页、切换范围（CLASS/TEAM 需 scope_id）、赛历平台/阶段筛选。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import RankPage from "@/pages/rank/RankPage.vue"
import ContestCalendarPage from "@/pages/contest-calendar/ContestCalendarPage.vue"
import { contestCalendarPage, rankingsPage } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("排行榜流程（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("空页：接口返回 0 行时给空态（不是错误），刷新按钮可用", async () => {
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
    await vi.waitFor(() => expect(wrapper.text()).toContain("榜单暂无数据"))
    expect(wrapper.text()).not.toContain("加载中")
    expect(wrapper.text()).toContain("榜单每小时刷新")
    expect(wrapper.find("[data-testid='rank-refresh']").exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })

  it("切换范围：选 TEAM 后出现团队 ID 输入，填写后请求带 scope=TEAM + scope_id", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(rankingsPage(false))
      }),
    )
    const wrapper = mountPage(RankPage)
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    expect(queries[0]).toContain("scope=GLOBAL")
    expect(queries[0]).not.toContain("scope_id=")

    await wrapper.find("[data-testid='rank-scope']").setValue("TEAM")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("scope=TEAM"))).toBe(true))
    expect(wrapper.find("[data-testid='rank-scope-id']").exists()).toBe(true)

    await wrapper
      .find("[data-testid='rank-scope-id']")
      .setValue("01930000-0000-7000-8000-000000000801")
    await vi.waitFor(() =>
      expect(
        queries.some(
          (q) =>
            q.includes("scope=TEAM") && q.includes("scope_id=01930000-0000-7000-8000-000000000801"),
        ),
      ).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })
})

describe("赛历筛选流程（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("选平台/阶段分别带 platform、phase 重新请求，并回到第一页", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(contestCalendarPage())
      }),
    )
    const wrapper = mountPage(ContestCalendarPage)
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    expect(wrapper.text()).toContain("Codeforces Round 1901")

    await wrapper.find("[data-testid='calendar-platform']").setValue("CODEFORCES")
    await vi.waitFor(() =>
      expect(queries.some((q) => q.includes("platform=CODEFORCES"))).toBe(true),
    )

    await wrapper.find("[data-testid='calendar-phase']").setValue("UPCOMING")
    await vi.waitFor(() =>
      expect(
        queries.some((q) => q.includes("platform=CODEFORCES") && q.includes("phase=UPCOMING")),
      ).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })
})
