/**
 * 比赛单页（/contests）：比赛记录 / 比赛日历、筛选、空态、游标，以及比赛排行榜的官方名次 null 语义。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import ContestsPage from "@/pages/contests/ContestsPage.vue"
import ContestDetailPage from "@/pages/contests/ContestDetailPage.vue"
import {
  CONTEST_MATRIX,
  CONTEST_MATRIX_WITH_OFFICIAL,
  contestCalendarPage,
  contestsPage,
  problemResponse,
  json,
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

const depthOf = (wrapper: ReturnType<typeof mountWith>): string | undefined =>
  wrapper.find('[data-testid="cursor-depth"]').attributes("data-depth")

const captureContestQueries = (): URLSearchParams[] => {
  const queries: URLSearchParams[] = []
  server.use(
    http.get("/api/contests", ({ request }) => {
      queries.push(new URL(request.url).searchParams)
      return json(contestsPage())
    }),
  )
  return queries
}

describe("比赛记录（默认全部比赛）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.query = {}
  })

  it("默认展示全站比赛并带 scope=ALL；卡片显示平台、时间、题数、外链与个人成绩", async () => {
    const queries = captureContestQueries()
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(2))
    expect(queries[0]!.get("scope")).toBe("ALL")
    expect(queries[0]!.get("joined")).toBeNull()
    expect(wrapper.get('[data-testid="tab-records"]').attributes("aria-selected")).toBe("true")
    expect(wrapper.get('[data-testid="scope-all"]').attributes("aria-selected")).toBe("true")

    const cards = wrapper.findAll('[data-testid="contest-card"]')
    const cf = cards[0]!
    expect(cf.text()).toContain("CodeForces")
    expect(cf.get('[data-testid="contest-total"]').text()).toContain("6")
    expect(cf.get('[data-testid="contest-time-text"]').text()).toBe("12-07 20:00 — 12-07 22:15")
    expect(cf.get('[data-testid="contest-title-link"]').attributes("href")).toBe(
      "/contests/01930000-0000-7000-8000-000000000901",
    )
    expect(cf.get('[data-testid="contest-rank"]').text()).toContain("12")
    expect(cf.get('[data-testid="contest-ac"]').text()).toContain("3")
    const external = cf.get('[data-testid="contest-external"]')
    expect(external.attributes("href")).toBe("https://codeforces.com/contest/1900")
    expect(external.attributes("target")).toBe("_blank")
    expect(external.attributes("rel")).toContain("noopener")

    // 未参加（rank/ac 都为 null）不展示个人成绩
    const lc = cards[1]!
    expect(lc.get('[data-testid="contest-title-link"]').attributes("href")).toBe(
      "/contests/01930000-0000-7000-8000-000000000902",
    )
    expect(lc.find('[data-testid="contest-personal"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })

  it("参加过的比赛 rank 为 null 时显示「—」，AC 仍显示真实值，不冒充 0", async () => {
    server.use(
      http.get("/api/contests", () =>
        json(contestsPage([{ ...contestsPage().items[1], rank: null, ac_count: 2 }])),
      ),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="contest-rank"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="contest-rank"]').text()).toBe("—")
    expect(wrapper.get('[data-testid="contest-ac"]').text()).toContain("2")
    expect(wrapper.get('[data-testid="contest-rank"]').text()).not.toBe("0")
    await settle()
    wrapper.unmount()
  })

  it("旧链接 ?tab=joined 落到「我参加的」并传 joined=true；?tab=all 落到全部比赛", async () => {
    mocks.route.query = { tab: "joined" }
    const queries = captureContestQueries()
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="contest-card"]').length).toBeGreaterThan(0),
    )
    expect(wrapper.get('[data-testid="scope-joined"]').attributes("aria-selected")).toBe("true")
    expect(queries[0]!.get("scope")).toBe("ALL")
    expect(queries[0]!.get("joined")).toBe("true")
    await settle()
    wrapper.unmount()

    mocks.route.query = { tab: "all" }
    const allQueries = captureContestQueries()
    const second = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(second.findAll('[data-testid="contest-card"]').length).toBeGreaterThan(0),
    )
    expect(second.get('[data-testid="scope-all"]').attributes("aria-selected")).toBe("true")
    expect(allQueries[0]!.get("joined")).toBeNull()
    await settle()
    second.unmount()
  })

  it("切换到「我参加的」更新 URL 并带 joined=true 重新请求", async () => {
    const queries: URLSearchParams[] = []
    server.use(
      http.get("/api/contests", ({ request }) => {
        const params = new URL(request.url).searchParams
        queries.push(params)
        const page = contestsPage()
        return json(
          params.get("joined") === "true"
            ? {
                ...page,
                items: page.items.filter((item) => item.rank !== null || item.ac_count !== null),
              }
            : page,
        )
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(2))
    await wrapper.get('[data-testid="scope-joined"]').trigger("click")
    expect(mocks.replace).toHaveBeenCalledWith({
      path: "/contests",
      query: { tab: "records", scope: "joined" },
    })
    await vi.waitFor(() => expect(queries.some((q) => q.get("joined") === "true")).toBe(true))
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(1))
    expect(wrapper.get('[data-testid="contest-title-link"]').attributes("href")).toBe(
      "/contests/01930000-0000-7000-8000-000000000901",
    )
    await settle()
    wrapper.unmount()
  })

  it("平台 chips：六个平台齐全，选中态 aria-pressed 明确，点击带 platform 重新请求", async () => {
    const queries = captureContestQueries()
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="contest-card"]').length).toBeGreaterThan(0),
    )
    const platformIds = [
      "contest-platform-all",
      "contest-platform-codeforces",
      "contest-platform-atcoder",
      "contest-platform-nowcoder",
      "contest-platform-luogu",
      "contest-platform-qoj",
      "contest-platform-leetcode",
    ]
    const platformGroup = wrapper.get('[data-testid="contest-platform"]')
    expect(platformGroup.findAll("button").map((b) => b.attributes("data-testid"))).toEqual(
      platformIds,
    )
    expect(
      platformGroup.get('[data-testid="contest-platform-all"]').attributes("aria-pressed"),
    ).toBe("true")
    await wrapper.get('[data-testid="contest-platform-luogu"]').trigger("click")
    expect(wrapper.get('[data-testid="contest-platform-luogu"]').attributes("aria-pressed")).toBe(
      "true",
    )
    expect(wrapper.get('[data-testid="contest-platform-all"]').attributes("aria-pressed")).toBe(
      "false",
    )
    await vi.waitFor(() => expect(queries.some((q) => q.get("platform") === "LUOGU")).toBe(true))
    await wrapper.get('[data-testid="contest-platform-all"]').trigger("click")
    await vi.waitFor(() => expect(queries.some((q) => q.get("platform") === null)).toBe(true))
    await settle()
    wrapper.unmount()
  })

  it("搜索：回车立即请求、清空可操作；输入有防抖", async () => {
    const queries = captureContestQueries()
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="contest-card"]').length).toBeGreaterThan(0),
    )
    const input = wrapper.get('[data-testid="contest-search"]')
    await input.setValue("round")
    await input.trigger("keyup.enter")
    await vi.waitFor(() => expect(queries.some((q) => q.get("q") === "round")).toBe(true))
    await wrapper.get('[data-testid="contest-search-clear"]').trigger("click")
    await vi.waitFor(() => expect(queries.some((q) => q.get("q") === null)).toBe(true))
    expect((input.element as HTMLInputElement).value).toBe("")

    await input.setValue("leetcode")
    await vi.waitFor(() => expect(queries.some((q) => q.get("q") === "leetcode")).toBe(true), {
      timeout: 1500,
    })
    await settle()
    wrapper.unmount()
  })

  it("重置筛选清空平台、时间与关键词并回到第一页", async () => {
    const queries = captureContestQueries()
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="contest-card"]').length).toBeGreaterThan(0),
    )
    await wrapper.get('[data-testid="contest-platform-atcoder"]').trigger("click")
    await wrapper.get('[data-testid="contest-time-30d"]').trigger("click")
    const input = wrapper.get('[data-testid="contest-search"]')
    await input.setValue("abc")
    await input.trigger("keyup.enter")
    await vi.waitFor(() =>
      expect(
        queries.some(
          (q) => q.get("platform") === "ATCODER" && q.get("from") !== null && q.get("q") === "abc",
        ),
      ).toBe(true),
    )
    await wrapper.get('[data-testid="contest-filters-reset"]').trigger("click")
    await vi.waitFor(() => {
      const last = queries[queries.length - 1]!
      expect(last.get("platform")).toBeNull()
      expect(last.get("from")).toBeNull()
      expect(last.get("to")).toBeNull()
      expect(last.get("q")).toBeNull()
    })
    expect((input.element as HTMLInputElement).value).toBe("")
    expect(wrapper.get('[data-testid="contest-platform-all"]').attributes("aria-pressed")).toBe(
      "true",
    )
    expect(wrapper.get('[data-testid="contest-time-all"]').attributes("aria-pressed")).toBe("true")
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试重新请求", async () => {
    let calls = 0
    const failureDetail = "比赛服务暂时不可用"
    server.use(
      http.get("/api/contests", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", failureDetail)
        return json(contestsPage())
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(failureDetail)
    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="contest-card"]').length).toBeGreaterThan(0),
    )
    expect(calls).toBe(2)
    await settle()
    wrapper.unmount()
  })
})

describe("比赛时间筛选（固定当前时刻）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.query = {}
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date("2026-12-19T10:00:00Z"))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("预设 chips 转换 RFC3339；自定义起止日期校验并发送上海自然日区间", async () => {
    const queries = captureContestQueries()
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(2))
    const timeGroup = wrapper.get('[data-testid="contest-time"]')
    expect(timeGroup.findAll("button").map((b) => b.attributes("data-testid"))).toEqual([
      "contest-time-all",
      "contest-time-7d",
      "contest-time-30d",
      "contest-time-90d",
      "contest-time-1y",
      "contest-time-custom",
    ])
    await wrapper.get('[data-testid="contest-time-7d"]').trigger("click")
    await vi.waitFor(() => {
      const hit = queries.find((q) => q.get("from") !== null && q.get("to") !== null)
      expect(hit).toBeTruthy()
      expect(Date.parse(hit!.get("to")!) - Date.parse(hit!.get("from")!)).toBe(7 * 86400000)
    })
    expect(wrapper.get('[data-testid="contest-time-7d"]').attributes("aria-pressed")).toBe("true")

    await wrapper.get('[data-testid="contest-time-custom"]').trigger("click")
    const from = wrapper.get('[data-testid="contest-time-from"]')
    const to = wrapper.get('[data-testid="contest-time-to"]')
    await from.setValue("2026-12-01")
    expect(wrapper.get('[data-testid="contest-time-error"]').text().trim().length).toBeGreaterThan(
      0,
    )
    await to.setValue("2026-12-10")
    await vi.waitFor(() => {
      const hit = queries.find((q) => q.get("from") === "2026-11-30T16:00:00.000Z")
      expect(hit).toBeTruthy()
      expect(hit!.get("to")).toBe("2026-12-10T15:59:59.000Z")
    })
    expect(wrapper.find('[data-testid="contest-time-error"]').exists()).toBe(false)

    const beforeInvalid = queries.length
    await to.setValue("2026-11-01")
    await vi.waitFor(() =>
      expect(
        wrapper.get('[data-testid="contest-time-error"]').text().trim().length,
      ).toBeGreaterThan(0),
    )
    expect(wrapper.get('[data-testid="contest-time-error"]').attributes("role")).toBe("alert")
    expect(queries.length).toBe(beforeInvalid)
    await settle()
    wrapper.unmount()
  })

  it("自定义日期未填完：保留已生效时间范围、提示补全，不悄悄清空；不限时间会清掉 from/to", async () => {
    const queries = captureContestQueries()
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="contest-card"]').length).toBeGreaterThan(0),
    )
    await wrapper.get('[data-testid="contest-time-7d"]').trigger("click")
    await vi.waitFor(() => {
      const last = queries[queries.length - 1]!
      expect(last.get("from")).not.toBeNull()
      expect(last.get("to")).not.toBeNull()
    })
    await settle()
    const before = queries.length

    await wrapper.get('[data-testid="contest-time-custom"]').trigger("click")
    await settle()
    expect(queries.length).toBe(before)
    expect(wrapper.get('[data-testid="contest-time-error"]').text().trim().length).toBeGreaterThan(
      0,
    )

    await wrapper.get('[data-testid="contest-time-from"]').setValue("2026-12-01")
    await settle()
    expect(queries.length).toBe(before)

    await wrapper.get('[data-testid="contest-time-to"]').setValue("2026-12-10")
    await vi.waitFor(() => {
      const last = queries[queries.length - 1]!
      expect(last.get("from")).toBe("2026-11-30T16:00:00.000Z")
      expect(last.get("to")).toBe("2026-12-10T15:59:59.000Z")
    })
    expect(wrapper.find('[data-testid="contest-time-error"]').exists()).toBe(false)

    await wrapper.get('[data-testid="contest-time-all"]').trigger("click")
    await vi.waitFor(() => {
      const last = queries[queries.length - 1]!
      expect(last.get("from")).toBeNull()
      expect(last.get("to")).toBeNull()
    })
    await settle()
    wrapper.unmount()
  })
})

describe("比赛记录空态", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.query = {}
  })

  it("无比赛：提示还没有比赛记录，可去比赛日历", async () => {
    server.use(http.get("/api/contests", () => json(contestsPage([]))))
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="contest-empty"]').exists()).toBe(true),
    )
    // 无记录空态只给去日历的出口，不出现筛选重置
    expect(wrapper.find('[data-testid="contest-empty-reset"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="contest-empty-calendar"]').exists()).toBe(true)
    await wrapper.get('[data-testid="contest-empty-calendar"]').trigger("click")
    expect(mocks.replace).toHaveBeenCalledWith({ path: "/contests", query: { tab: "calendar" } })
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="calendar-card"]')).toHaveLength(1))
    expect(wrapper.get('[data-testid="tab-calendar"]').attributes("aria-selected")).toBe("true")
    await settle()
    wrapper.unmount()
  })

  it("我参加的为空：提示还没有参加过的比赛，可查看全部比赛", async () => {
    mocks.route.query = { tab: "joined" }
    server.use(
      http.get("/api/contests", ({ request }) => {
        const joined = new URL(request.url).searchParams.get("joined") === "true"
        return json(joined ? contestsPage([]) : contestsPage())
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="contest-empty"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="contest-empty-all"]').exists()).toBe(true)
    await wrapper.get('[data-testid="contest-empty-all"]').trigger("click")
    expect(mocks.replace).toHaveBeenCalledWith({ path: "/contests", query: { tab: "records" } })
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(2))
    await settle()
    wrapper.unmount()
  })

  it("筛选无匹配：与无比赛文案不同，可重置筛选", async () => {
    server.use(
      http.get("/api/contests", ({ request }) => {
        const q = new URL(request.url).searchParams.get("q")
        return json(q ? contestsPage([]) : contestsPage())
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(2))
    const input = wrapper.get('[data-testid="contest-search"]')
    await input.setValue("zzz")
    await input.trigger("keyup.enter")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="contest-empty"]').exists()).toBe(true),
    )
    // 筛选无匹配用不同的空态分支：提供重置筛选出口
    expect(wrapper.find('[data-testid="contest-empty-reset"]').exists()).toBe(true)
    await wrapper.get('[data-testid="contest-empty-reset"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(2))
    expect((input.element as HTMLInputElement).value).toBe("")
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
      return json({
        ...contestsPage(),
        next: next ? linkOf(next) : null,
      })
    })
  }

  it("翻两页后逐页退回第一页：请求带对游标，页码与可用性跟着变", async () => {
    const requested: (string | null)[] = []
    server.use(serveContestPages(requested))
    const wrapper = mountWith(ContestsPage)

    await vi.waitFor(() => expect(requested.length).toBeGreaterThan(0))
    expect(depthOf(wrapper)).toBe("1")
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()

    await wrapper.get('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(requested).toContain("page2"))
    await vi.waitFor(() => expect(depthOf(wrapper)).toBe("2"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeUndefined()

    await wrapper.get('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(requested).toContain("page3"))
    await vi.waitFor(() => expect(depthOf(wrapper)).toBe("3"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeUndefined()

    await wrapper.get('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(requested.filter((c) => c === "page2")).toHaveLength(2))
    await vi.waitFor(() => expect(depthOf(wrapper)).toBe("2"))

    await wrapper.get('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(requested.filter((c) => c === null)).toHaveLength(2))
    await vi.waitFor(() => expect(depthOf(wrapper)).toBe("1"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()
    expect(requested).not.toContain("")
    await settle()
    wrapper.unmount()
  })
})

describe("比赛日历 tab", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.query = { tab: "calendar" }
  })

  it("渲染赛历卡片与时长；平台、阶段 chips 筛选并回到第一页", async () => {
    const queries: URLSearchParams[] = []
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        queries.push(new URL(request.url).searchParams)
        return json(contestCalendarPage())
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="calendar-card"]')).toHaveLength(1))
    expect(wrapper.get('[data-testid="tab-calendar"]').attributes("aria-selected")).toBe("true")
    expect(wrapper.get('[data-testid="calendar-card-phase"]').attributes("data-phase")).toBe(
      "UPCOMING",
    )
    const duration = wrapper.get('[data-testid="calendar-duration"]').text()
    expect(duration).toContain("2")
    expect(duration).toContain("15")
    expect(wrapper.get('[data-testid="calendar-time-text"]').text()).toBe(
      "12-10 20:00 — 12-10 22:15",
    )
    expect(queries[0]!.get("from")).not.toBeNull()
    expect(queries[0]!.get("to")).not.toBeNull()
    const platformGroup = wrapper.get('[data-testid="calendar-platform"]')
    expect(platformGroup.findAll("button")).toHaveLength(7)
    expect(wrapper.get('[data-testid="calendar-title-link"]').attributes("href")).toBe(
      "https://codeforces.com/contest/1901",
    )

    await wrapper.get('[data-testid="calendar-platform-luogu"]').trigger("click")
    await vi.waitFor(() => expect(queries.some((q) => q.get("platform") === "LUOGU")).toBe(true))
    expect(wrapper.get('[data-testid="calendar-platform-luogu"]').attributes("aria-pressed")).toBe(
      "true",
    )
    await wrapper.get('[data-testid="calendar-phase-upcoming"]').trigger("click")
    await vi.waitFor(() =>
      expect(
        queries.some((q) => q.get("platform") === "LUOGU" && q.get("phase") === "UPCOMING"),
      ).toBe(true),
    )
    await wrapper.get('[data-testid="calendar-filters-reset"]').trigger("click")
    await vi.waitFor(() => {
      const last = queries[queries.length - 1]!
      expect(last.get("platform")).toBeNull()
      expect(last.get("phase")).toBeNull()
    })
    await settle()
    wrapper.unmount()
  })

  it("赛历的「上一页」同样由前端栈决定：翻过去能退回第一页且不带游标", async () => {
    const requested: (string | null)[] = []
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        requested.push(cursor)
        return json({
          ...contestCalendarPage(),
          next: cursor ? null : "/api/contest-calendar?limit=20&cursor=cal2",
        })
      }),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(requested.length).toBeGreaterThan(0))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()

    await wrapper.get('[data-testid="cursor-next"]').trigger("click")
    await vi.waitFor(() => expect(requested).toContain("cal2"))
    await vi.waitFor(() => expect(depthOf(wrapper)).toBe("2"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeUndefined()

    await wrapper.get('[data-testid="cursor-prev"]').trigger("click")
    await vi.waitFor(() => expect(requested.filter((c) => c === null)).toHaveLength(2))
    await vi.waitFor(() => expect(depthOf(wrapper)).toBe("1"))
    expect(wrapper.get('[data-testid="cursor-prev"]').attributes("disabled")).toBeDefined()
    expect(requested).not.toContain("")
    await settle()
    wrapper.unmount()
  })

  it("空页：区间内没数据时给空态（不是错误），可重置筛选或回比赛记录", async () => {
    server.use(http.get("/api/contest-calendar", () => json(contestCalendarPage([]))))
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="calendar-empty"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="calendar-empty-records"]').exists()).toBe(true)
    await wrapper.get('[data-testid="calendar-empty-records"]').trigger("click")
    expect(mocks.replace).toHaveBeenCalledWith({ path: "/contests", query: { tab: "records" } })
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="contest-card"]')).toHaveLength(2))
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试", async () => {
    const failureDetail = "赛历服务不可用"
    server.use(
      http.get("/api/contest-calendar", () => problemResponse(500, "INTERNAL", failureDetail)),
    )
    const wrapper = mountWith(ContestsPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(failureDetail)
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
    server.use(http.get("/api/contests/:id/matrix", () => json(CONTEST_MATRIX)))
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="official-rank"]').length).toBeGreaterThan(0),
    )

    const ranks = wrapper.findAll('[data-testid="official-rank"]').map((cell) => cell.text().trim())
    expect(ranks.length).toBeGreaterThan(0)
    for (const text of ranks) expect(text).toBe("—")
    expect(ranks).not.toContain("0")

    const note = wrapper.get('[data-testid="official-rank-note"]')
    expect(note.text().trim().length).toBeGreaterThan(0)
    await settle()
    wrapper.unmount()
  })

  it("有官方名次时显示真实名次（对照组）", async () => {
    server.use(http.get("/api/contests/:id/matrix", () => json(CONTEST_MATRIX_WITH_OFFICIAL)))
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="official-rank"]').length).toBeGreaterThan(0),
    )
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
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="data-row"]')).toBeNull()
    await settle()
    wrapper.unmount()
  })

  it("失败：404 → 错误态 + 重试", async () => {
    const failureDetail = "比赛不存在"
    server.use(
      http.get("/api/contests/:id/matrix", () => problemResponse(404, "NOT_FOUND", failureDetail)),
    )
    const wrapper = mountWith(ContestDetailPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(failureDetail)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })
})
