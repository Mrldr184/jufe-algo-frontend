/** 首页全站排行榜窗口：请求参数 / 五态 / 公开字段 / 我 / 去完整榜单入口。 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import MeBadge from "@/shared/ui/MeBadge.vue"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import HomeRankingCard from "../HomeRankingCard.vue"

const USER_ID = "01930000-0000-7000-8000-000000000101"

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
      class_name: "2202 班",
      // 敏感字段即使被 mock 多带出来也绝不渲染
      student_id: "2202500001",
      email: "secret@example.com",
    },
    {
      rank: 2,
      user_id: USER_ID,
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      score: 987,
      week_score: null,
      class_name: "2202 班",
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

const RouterLinkStub = {
  props: ["to"],
  template: '<a :href="String(to)"><slot /></a>',
}

const mountCard = () =>
  mount(HomeRankingCard, { global: { stubs: { RouterLink: RouterLinkStub } } })

describe("首页全站排行榜窗口", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("加载中显示加载态；请求全站生涯前 10 并渲染公开字段与完整榜单入口", async () => {
    seed()
    const params: URLSearchParams[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        params.push(new URL(request.url).searchParams)
        return HttpResponse.json(rankings())
      }),
    )
    const wrapper = mountCard()
    expect(wrapper.find("[data-testid='loading-state']").exists()).toBe(true)
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-ranking-row']")).toHaveLength(2),
    )
    expect(params).toHaveLength(1)
    expect(params[0].get("scope")).toBe("GLOBAL")
    expect(params[0].get("period")).toBe("CAREER")
    expect(params[0].get("limit")).toBe("10")
    const rows = wrapper.findAll("[data-testid='home-ranking-row']")
    expect(rows[0].text()).toContain("1")
    expect(rows[0].text()).toContain("榜首同学")
    expect(rows[0].text()).toContain("1,420")
    expect(rows[1].text()).toContain("张三")
    expect(rows[1].text()).toContain("987")
    expect(rows[1].text()).toContain("我")
    // 本人徽标走共享 MeBadge（me-tag 胶囊），只出现在本人行
    expect(wrapper.findAllComponents(MeBadge)).toHaveLength(1)
    expect(rows[1].find(".me-tag").text()).toBe("我")
    expect(rows[0].find(".me-tag").exists()).toBe(false)
    // 首页排行窗口不渲染排行榜页的「我的排名」置顶条
    expect(wrapper.find("[data-testid='my-rank-bar']").exists()).toBe(false)
    expect(wrapper.text()).not.toContain("我的排名")
    // 隐私字段不渲染
    expect(wrapper.text()).not.toContain("2202500001")
    expect(wrapper.text()).not.toContain("secret@example.com")
    const link = wrapper.get("[data-testid='home-ranking-all']")
    expect(link.text()).toContain("查看完整排行榜")
    expect(link.attributes("href")).toBe("/rank")
    expect(rows[0].attributes("href")).toBe("/users/01930000-0000-7000-8000-000000000701")
    expect(rows[1].attributes("href")).toBe("/users/" + USER_ID)
    wrapper.unmount()
  })

  it("没有排行数据时给空态与说明", async () => {
    seed()
    server.use(http.get("/api/rankings", () => HttpResponse.json({ ...rankings(), items: [] })))
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.find("[data-testid='empty-state']").exists()).toBe(true))
    expect(wrapper.text()).toContain("暂无排行数据")
    expect(wrapper.find("[data-testid='home-ranking-all']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("失败给可重试错误态，重试后恢复", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/rankings", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "榜单暂时不可用")
        return HttpResponse.json(rankings())
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.text()).toContain("榜单暂时不可用"))
    await wrapper.get("[data-testid='error-retry']").trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-ranking-row']")).toHaveLength(2),
    )
    expect(calls).toBe(2)
    wrapper.unmount()
  })

  it("KeepAlive 回访：上次是空态时，刷新在途仍保留空态且不闪 LoadingState，数据到达后更新", async () => {
    seed()
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/rankings", async () => {
        calls += 1
        if (calls > 1) await refreshGate
        return HttpResponse.json(calls > 1 ? rankings() : { ...rankings(), items: [] })
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(HomeRankingCard, {
      stubs: { RouterLink: RouterLinkStub },
    })
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    const card = wrapper.get('[data-testid="home-ranking"]')
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="home-ranking"]').element).toBe(card.element)
    expect(card.find(".card-b").attributes("aria-busy")).toBe("true")

    await new Promise((resolve) => setTimeout(resolve, 320))
    await nextTick()
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)

    releaseRefresh()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-ranking-row']")).toHaveLength(2),
    )
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()
    wrapper.unmount()
  })
})
