/**
 * 排行榜页：渲染 / 游标翻页 / 非法游标恢复 / 范围下拉（拿不到的选项不显示）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import RankPage from "@/pages/rank/RankPage.vue"
import { USER_DETAIL, problemResponse, rankingsPage } from "@/test/msw/handlers"
import { TEAM_A, teamsPage } from "@/test/msw/teamHandlers"
import { useAuthStore } from "@/shared/stores/auth"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: vi.fn(),
      replace: vi.fn(),
      currentRoute: { value: { name: "Rank" } },
    }),
    useRoute: () => ({ name: "Rank", path: "/rank", query: {} }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const mountPage = () =>
  mount(RankPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const signIn = (role: "STUDENT" | "TEACHER" | "ASSISTANT" | "ADMIN" = "STUDENT"): void => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "s20230001",
      name: "张三",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const scopeOptionTexts = (wrapper: ReturnType<typeof mountPage>): string[] =>
  wrapper
    .find('[data-testid="rank-scope"]')
    .findAll("option")
    .map((option) => option.text())

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("排行榜页", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("成功：渲染名次/分数，week_score 缺失显示「—」而不是 0", async () => {
    server.use(http.get("/api/rankings", () => HttpResponse.json(rankingsPage(true))))
    const wrapper = mountPage()
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toBe("排行榜")
    expect(wrapper.get('[data-testid="rank-tab-ranking"]').attributes("aria-selected")).toBe("true")
    expect(wrapper.get('[data-testid="rank-tab-classes"]').exists()).toBe(true)
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    expect(wrapper.text()).toContain("420")
    // 第二条 week_score=null
    const rows = wrapper.findAll('[data-testid="data-row"]')
    const second = rows.find((row) => row.text().includes("李四"))
    expect(second).toBeTruthy()
    expect(second!.text()).toContain("—")
    expect(second!.text()).not.toMatch(/(^|\s)0(\s|$)/)
    await settle()
    wrapper.unmount()
  })

  it("显示数据生成时间，并说明抓取有延迟（不说成实时）", async () => {
    server.use(http.get("/api/rankings", () => HttpResponse.json(rankingsPage(true))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const note = wrapper.get('[data-testid="rank-generated-at"]').text()
    // generated_at 来自响应（fixture: 2026-12-08T03:00:00Z → 北京时间 12-08 11:00）
    expect(note).toContain("数据生成于")
    expect(note).toContain("12-08 11:00")
    expect(note).toContain("延迟")
    expect(note).not.toContain("实时")
    await settle()
    wrapper.unmount()
  })

  it("翻页用 cursor：点下一页时请求带 cursor，且按钮状态由 next 决定", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        const url = new URL(request.url)
        queries.push(url.search)
        // 第二页：next=null（末页）
        return HttpResponse.json(rankingsPage(!url.searchParams.get("cursor")))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const buttons = wrapper.findAll("nav[aria-label='分页'] button")
    expect(buttons.length).toBe(2)
    // 第一页：上一页禁用
    expect(buttons[0]!.attributes("disabled")).toBeDefined()
    await buttons[1]!.trigger("click")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("cursor="))).toBe(true))
    expect(queries[0]).not.toContain("cursor=")
    await settle()
    wrapper.unmount()
  })

  it("非法游标 400：给人话 + 「回到第一页重试」，且不静默失败", async () => {
    let calls = 0
    server.use(
      http.get("/api/rankings", ({ request }) => {
        calls += 1
        const cursor = new URL(request.url).searchParams.get("cursor")
        if (cursor) return problemResponse(400, "INVALID_ARGUMENT", "游标无效或已过期。")
        return HttpResponse.json(rankingsPage(true))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    const buttons = wrapper.findAll("nav[aria-label='分页'] button")
    await buttons[1]!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="cursor-error"]')).toBeTruthy(),
    )
    // 重试按钮存在且能回到第一页
    ;(document.querySelector('[data-testid="cursor-retry"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("张三"))
    expect(calls).toBeGreaterThanOrEqual(3)
    await settle()
    wrapper.unmount()
  })

  it("范围下拉只有拿得到的项：没有班级、没有团队时只剩全站", async () => {
    signIn("STUDENT")
    server.use(
      http.get("/api/users/:id", () =>
        HttpResponse.json({
          ...USER_DETAIL,
          admin_class: null,
          elective_class: null,
        }),
      ),
      http.get("/api/teams", () => HttpResponse.json(teamsPage([TEAM_A]))),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(scopeOptionTexts(wrapper).length).toBe(1))
    expect(scopeOptionTexts(wrapper)).toEqual(["全站"])
    // 不摆一个点了必报错的壳：手填 UUID 输入框不存在
    expect(wrapper.find('[data-testid="rank-scope-id"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })

  it("有班级/团队时下拉出现「我的班级 / 我的团队」，选中后带各自的 scope_id", async () => {
    signIn("STUDENT")
    const queries: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(rankingsPage(false))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(scopeOptionTexts(wrapper).length).toBe(3))
    expect(scopeOptionTexts(wrapper)).toEqual(["全站", "我的班级", "我的团队"])
    expect(wrapper.find('[data-testid="rank-scope-id"]').exists()).toBe(false)

    await wrapper.find('[data-testid="rank-scope"]').setValue("CLASS")
    await vi.waitFor(() =>
      expect(
        queries.some(
          (q) => q.includes("scope=CLASS") && q.includes("scope_id=" + USER_DETAIL.admin_class?.id),
        ),
      ).toBe(true),
    )

    await wrapper.find('[data-testid="rank-scope"]').setValue("TEAM")
    await vi.waitFor(() =>
      expect(
        queries.some((q) => q.includes("scope=TEAM") && q.includes("scope_id=" + TEAM_A.id)),
      ).toBe(true),
    )
    await settle()
    wrapper.unmount()
  })

  it("切换周期保留：本周会带 period=WEEK", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        queries.push(new URL(request.url).search)
        return HttpResponse.json(rankingsPage(false))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(queries.length).toBeGreaterThan(0))
    await wrapper.find('[data-testid="rank-period"]').setValue("WEEK")
    await vi.waitFor(() => expect(queries.some((q) => q.includes("period=WEEK"))).toBe(true))
    await settle()
    wrapper.unmount()
  })

  it("空态：还没有排名数据 + 刷新按钮，点击重新请求", async () => {
    let calls = 0
    server.use(
      http.get("/api/rankings", () => {
        calls += 1
        return HttpResponse.json({ ...rankingsPage(false), items: [] })
      }),
    )
    const wrapper = mountPage()
    // 先等首次请求落地，避开 onMounted 前的空态闪现
    await vi.waitFor(() => expect(calls).toBeGreaterThanOrEqual(1))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="empty-refresh-rank"]').exists()).toBe(true),
    )
    const emptyRefresh = wrapper.get('[data-testid="empty-refresh-rank"]')
    const before = calls
    await emptyRefresh.trigger("click")
    await vi.waitFor(() => expect(calls).toBeGreaterThan(before))
    await settle()
    wrapper.unmount()
  })

  it("失败：500 → 错误态 + 重试按钮", async () => {
    server.use(
      http.get("/api/rankings", () => problemResponse(500, "INTERNAL", "榜单服务暂时不可用")),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("榜单服务暂时不可用"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })

  describe("我的排名（my_rank）", () => {
    const selfRow = (overrides: Record<string, unknown> = {}) => ({
      rank: 65,
      user_id: "01930000-0000-7000-8000-000000000001",
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      class_name: "2202 班",
      team_name: null,
      score: 420,
      week_score: 12,
      last_submit_at: null,
      ...overrides,
    })

    it("主榜：不在第一页也在表格上方显示置顶条；翻页后置顶条与本人行同时存在", async () => {
      signIn("STUDENT")
      const me = selfRow()
      const other = {
        ...selfRow({
          rank: 1,
          user_id: "01930000-0000-7000-8000-000000000702",
          username: "s20230002",
          name: "李四",
        }),
        week_score: null,
      }
      const queries: string[] = []
      server.use(
        http.get("/api/rankings", ({ request }) => {
          const url = new URL(request.url)
          queries.push(url.search)
          if (!url.searchParams.get("cursor")) {
            return HttpResponse.json({ ...rankingsPage(true), items: [other], my_rank: me })
          }
          return HttpResponse.json({ ...rankingsPage(false), items: [me], my_rank: me })
        }),
      )
      const wrapper = mountPage()
      await vi.waitFor(() => expect(wrapper.text()).toContain("第 65 名"))
      expect(wrapper.get('[data-testid="my-rank-bar"]').text()).toContain("我的排名")
      expect(wrapper.get('[data-testid="my-rank-bar"]').text()).toContain("张三")
      expect(wrapper.get('[data-testid="my-rank-bar"]').text()).toContain("已解决题数")
      let rows = wrapper.findAll('[data-testid="data-row"]')
      expect(rows).toHaveLength(1)
      expect(rows[0]!.text()).not.toContain("我")

      const buttons = wrapper.findAll("nav[aria-label='分页'] button")
      await buttons[1]!.trigger("click")
      await vi.waitFor(() =>
        expect(wrapper.findAll('[data-testid="data-row"]')[0]?.text()).toContain("张三"),
      )
      rows = wrapper.findAll('[data-testid="data-row"]')
      expect(rows[0]!.text()).toContain("我")
      expect(wrapper.findAll('[data-testid="my-rank-bar"]')).toHaveLength(1)
      expect(wrapper.get('[data-testid="my-rank-bar"]').text()).toContain("第 65 名")
      await vi.waitFor(() => expect(queries.filter((q) => q.includes("cursor="))).toHaveLength(1))
      expect(queries).toHaveLength(2)
      await settle()
      wrapper.unmount()
    })

    it("切换周期：置顶条换成新响应里的 my_rank，不残留上一份的值", async () => {
      signIn("STUDENT")
      server.use(
        http.get("/api/rankings", ({ request }) => {
          const period = new URL(request.url).searchParams.get("period") ?? "CAREER"
          return HttpResponse.json({
            ...rankingsPage(false),
            period,
            items: [selfRow(period === "WEEK" ? { rank: 7, score: 55, week_score: 55 } : {})],
            my_rank: selfRow(period === "WEEK" ? { rank: 7, score: 55, week_score: 55 } : {}),
          })
        }),
      )
      const wrapper = mountPage()
      await vi.waitFor(() => expect(wrapper.text()).toContain("第 65 名"))
      await wrapper.find('[data-testid="rank-period"]').setValue("WEEK")
      await vi.waitFor(() => expect(wrapper.text()).toContain("第 7 名"))
      expect(wrapper.get('[data-testid="my-rank-bar"]').text()).not.toContain("65")
      expect(wrapper.get('[data-testid="my-rank-bar"]').text()).toContain("55")
      await settle()
      wrapper.unmount()
    })

    it("教师 / my_rank 为 null：没有置顶条，也不会给任何行加「我」", async () => {
      signIn("TEACHER")
      server.use(
        http.get("/api/rankings", () =>
          HttpResponse.json({ ...rankingsPage(false), my_rank: null }),
        ),
      )
      const wrapper = mountPage()
      await vi.waitFor(() => expect(wrapper.text()).toContain("李四"))
      expect(wrapper.find('[data-testid="my-rank-bar"]').exists()).toBe(false)
      expect(wrapper.text()).not.toContain("我的排名")
      for (const row of wrapper.findAll('[data-testid="data-row"]')) {
        expect(row.text()).not.toContain("我")
      }
      await settle()
      wrapper.unmount()
    })
  })
})
