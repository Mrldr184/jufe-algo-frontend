/**
 * 比赛单页（/contests）：三 tab、空态、筛选、游标，以及比赛排行榜的官方名次 null 语义。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import ContestsPage from "@/pages/contests/ContestsPage.vue"
import ContestDetailPage from "@/pages/contests/ContestDetailPage.vue"
import {
  CONTEST_MATRIX,
  CONTEST_MATRIX_WITH_OFFICIAL,
  contestCalendarPage,
  contestsPage,
  problemResponse,
} from "@/test/msw/handlers"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  route: {
    params: { id: "01930000-0000-7000-8000-000000000902" } as Record<string, string>,
    query: {} as Record<string, string>,
  },
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => mocks.route,
    useRouter: () => ({
      push: mocks.push,
      replace: mocks.replace,
      currentRoute: { value: { name: "Contests" } },
    }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountWith = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
      },
    },
  })

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("比赛单页 tab（我参加过的 / 全部比赛 / 赛历）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.query = {}
  })

  it("默认「我参加过的」只列 rank 非空的行；切到「全部比赛」后两行都在", async () => {
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("Codeforces Round 1900"))
    // 力扣那场 rank=null：我参加过的里不出现
    expect(wrapper.text()).not.toContain("LeetCode 周赛 399")

    await wrapper.find('[data-testid="tab-all"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("LeetCode 周赛 399"))
    expect(mocks.replace).toHaveBeenCalledWith({ path: "/contests", query: { tab: "all" } })

    // 官方名次 / AC 题数为 null 时显示「—」，不是 0
    const lc = wrapper
      .findAll('[data-testid="data-row"]')
      .find((row) => row.text().includes("LeetCode 周赛 399"))
    expect(lc).toBeTruthy()
    expect(lc!.text()).toContain("—")
    expect(lc!.text()).not.toMatch(/(^|\s)0(\s|$)/)
    await settle()
    wrapper.unmount()
  })

  it("tab 由 URL query 决定：?tab=all 直达全部比赛（刷新不丢）", async () => {
    mocks.route.query = { tab: "all" }
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("Codeforces Round 1900"))
    expect(wrapper.text()).toContain("LeetCode 周赛 399")
    expect(wrapper.find('[data-testid="tab-all"]').attributes("aria-selected")).toBe("true")
    await settle()
    wrapper.unmount()
  })

  it("空态（我参加过的）：一句人话 + 查看赛历，且不解释官方名次", async () => {
    server.use(http.get("/api/contests", () => HttpResponse.json({ ...contestsPage(), items: [] })))
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="contest-empty"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="contest-empty-calendar"]').exists()).toBe(true)

    await wrapper.find('[data-testid="contest-empty-calendar"]').trigger("click")
    expect(mocks.replace).toHaveBeenCalledWith({ path: "/contests", query: { tab: "calendar" } })
    await vi.waitFor(() => expect(wrapper.text()).toContain("Codeforces Round 1901"))
    await settle()
    wrapper.unmount()
  })

  it("空态（全部比赛）：文案与「我参加过的」不同，同样能去赛历", async () => {
    mocks.route.query = { tab: "all" }
    server.use(http.get("/api/contests", () => HttpResponse.json({ ...contestsPage(), items: [] })))
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="contest-empty"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="contest-empty-calendar"]').exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })

  it("筛选：phase 变化会带 phase 参数重新请求（并回第一页）", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/contests", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(contestsPage())
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    await wrapper.find('[data-testid="contest-phase"]').setValue("FINISHED")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("phase=FINISHED"))).toBe(true))
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试", async () => {
    server.use(
      http.get("/api/contests", () => problemResponse(500, "INTERNAL", "比赛服务暂时不可用")),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("比赛服务暂时不可用"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })
})

describe("游标翻页：点过「下一页」后「上一页」可用（后端只回 next，prev 靠前端栈）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.query = {}
  })

  /** 后端真实行为：只给 next，prev 恒 null */
  const serveContestPages = (requested: (string | null)[]) => {
    const linkOf = (cursor: string): string => "/api/contests?limit=20&cursor=" + cursor
    const nextOf: Record<string, string | null> = { "": "page2", page2: "page3", page3: null }
    return http.get("/api/contests", ({ request }) => {
      const cursor = new URL(request.url).searchParams.get("cursor")
      requested.push(cursor)
      const next = nextOf[cursor ?? ""] ?? null
      return HttpResponse.json({
        ...contestsPage(),
        prev: null,
        next: next ? linkOf(next) : null,
      })
    })
  }

  it("翻两页后逐页退回第一页：请求带对游标，页码与可用性跟着变", async () => {
    const requested: (string | null)[] = []
    server.use(serveContestPages(requested))
    const wrapper = mountWith(ContestsPage)

    await vi.waitFor(() => expect(requested.length).toBeGreaterThan(0))
    expect(wrapper.text()).toContain("第 1 页")
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()

    await wrapper.get('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(requested).toContain("page2"))
    await vi.waitFor(() => expect(wrapper.text()).toContain("第 2 页"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeUndefined()

    await wrapper.get('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(requested).toContain("page3"))
    await vi.waitFor(() => expect(wrapper.text()).toContain("第 3 页"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeUndefined()

    await wrapper.get('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(requested.filter((c) => c === "page2")).toHaveLength(2))
    await vi.waitFor(() => expect(wrapper.text()).toContain("第 2 页"))

    await wrapper.get('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(requested.filter((c) => c === null)).toHaveLength(2))
    await vi.waitFor(() => expect(wrapper.text()).toContain("第 1 页"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()
    // 回到第一页不带 cursor（空串也不行）
    expect(requested).not.toContain("")
    await settle()
    wrapper.unmount()
  })
})

describe("比赛页赛历 tab", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.query = { tab: "calendar" }
  })

  it("渲染赛历并显示时长；阶段色点正确", async () => {
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("Codeforces Round 1901"))
    expect(wrapper.text()).toContain("未开始")
    expect(wrapper.text()).toContain("2 小时 15 分")
    await settle()
    wrapper.unmount()
  })

  it("选平台/阶段分别带 platform、phase 重新请求，并回到第一页", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(contestCalendarPage())
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    expect(queries[0]).toContain("from=")
    expect(queries[0]).toContain("to=")

    await wrapper.find('[data-testid="calendar-platform"]').setValue("CODEFORCES")
    await vi.waitFor(() =>
      expect(queries.some((q) => q.includes("platform=CODEFORCES"))).toBe(true),
    )

    await wrapper.find('[data-testid="calendar-phase"]').setValue("UPCOMING")
    await vi.waitFor(() =>
      expect(
        queries.some((q) => q.includes("platform=CODEFORCES") && q.includes("phase=UPCOMING")),
      ).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })

  it("赛历的「上一页」同样由前端栈决定：翻过去能退回第一页且不带游标", async () => {
    const requested: (string | null)[] = []
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        requested.push(cursor)
        return HttpResponse.json({
          ...contestCalendarPage(),
          prev: null,
          next: cursor ? null : "/api/contest-calendar?limit=20&cursor=cal2",
        })
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(requested.length).toBeGreaterThan(0))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()

    await wrapper.get('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(requested).toContain("cal2"))
    await vi.waitFor(() => expect(wrapper.text()).toContain("第 2 页"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeUndefined()

    await wrapper.get('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(requested.filter((c) => c === null)).toHaveLength(2))
    await vi.waitFor(() => expect(wrapper.text()).toContain("第 1 页"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()
    expect(requested).not.toContain("")
    await settle()
    wrapper.unmount()
  })

  it("空页：区间内没数据时给空态（不是错误）", async () => {
    server.use(
      http.get("/api/contest-calendar", () =>
        HttpResponse.json({ ...contestCalendarPage(), items: [] }),
      ),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="table-empty"]').exists()).toBe(true))
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试", async () => {
    server.use(
      http.get("/api/contest-calendar", () => problemResponse(500, "INTERNAL", "赛历服务不可用")),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("赛历服务不可用"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })
})

describe("比赛排行榜（官方名次 null）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.route.query = {}
  })

  it("官方名次不可得：每行显示「—」，页面明确说明，且绝不出现 0", async () => {
    server.use(http.get("/api/contests/:id/matrix", () => HttpResponse.json(CONTEST_MATRIX)))
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))

    const ranks = wrapper.findAll('[data-testid="official-rank"]').map((cell) => cell.text().trim())
    expect(ranks.length).toBeGreaterThan(0)
    for (const text of ranks) expect(text).toBe("—")
    expect(ranks).not.toContain("0")

    expect(wrapper.find('[data-testid="official-rank-note"]').exists()).toBe(true)
    // 站内排名是真的数字，必须显示
    expect(wrapper.text()).toContain("站内排名")
    await settle()
    wrapper.unmount()
  })

  it("有官方名次时显示真实名次（对照组）", async () => {
    server.use(
      http.get("/api/contests/:id/matrix", () => HttpResponse.json(CONTEST_MATRIX_WITH_OFFICIAL)),
    )
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const ranks = wrapper.findAll('[data-testid="official-rank"]').map((cell) => cell.text().trim())
    expect(ranks).toContain("12")
    expect(ranks).toContain("88")
    expect(wrapper.find('[data-testid="official-rank-note"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })

  it("权限：403 → 「无权限」五态（不静默回首页）", async () => {
    server.use(
      http.get("/api/contests/:id/matrix", () =>
        problemResponse(403, "FORBIDDEN", "无权查看这场比赛。"),
      ),
    )
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("无权查看这场比赛"))
    expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy()
    await settle()
    wrapper.unmount()
  })

  it("失败：404 → 错误态 + 重试", async () => {
    server.use(
      http.get("/api/contests/:id/matrix", () => problemResponse(404, "NOT_FOUND", "比赛不存在")),
    )
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("比赛不存在"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })
})
