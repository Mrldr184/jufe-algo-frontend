/**
 * 首页「平台最近比赛」卡：加载 / 失败 / 空态 / 有数据。
 * 数据源是平台赛历（/api/contest-calendar），行是平台外链（新窗口），不再进站内详情。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { homeContestEntry as entry, json, pageOf, problemResponse } from "@/test/msw/handlers"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import RecentContestsCard from "../RecentContestsCard.vue"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRouter: () => ({ push }) }
})

const page = (items: Record<string, unknown>[]) => pageOf(items, "/api/contest-calendar?limit=3")

const mountCard = () => mount(RecentContestsCard)

describe("首页平台最近比赛卡", () => {
  beforeEach(() => {
    push.mockClear()
  })

  it("加载中显示加载态", async () => {
    server.use(http.get("/api/contest-calendar", () => json(page([]))))
    const wrapper = mountCard()
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    // 等请求落地再卸载，避免未完成的请求串到下一个用例的 handler
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    wrapper.unmount()
  })

  it("有赛程：请求带 limit=3 与 from，渲染 3 条平台外链", async () => {
    const requests: URL[] = []
    const first = entry(1, "第一场")
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        requests.push(new URL(request.url))
        return json(page([first, entry(2, "第二场"), entry(3, "第三场")]))
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-contest-row']").length).toBe(3),
    )
    const rows = wrapper.findAll("[data-testid='home-contest-row']")

    expect(requests[0]?.searchParams.get("limit")).toBe("3")
    const from = requests[0]?.searchParams.get("from") ?? ""
    const invalidFromReason = "from 应是 RFC3339 时间"
    expect(Number.isNaN(Date.parse(from)), invalidFromReason).toBe(false)

    expect(rows[0]!.element.tagName).toBe("A")
    expect(rows[0]!.attributes("href")).toBe("https://codeforces.com/contest/1901")
    expect(rows[0]!.attributes("target")).toBe("_blank")
    expect(rows[0]!.attributes("rel")).toContain("noopener")
    expect(rows[0]!.attributes("rel")).toContain("noreferrer")

    expect(rows[0]!.text()).toContain(first.title)
    expect(wrapper.text()).toContain("CodeForces")
    const phase = rows[0]!.get('[data-testid="home-contest-phase"]')
    expect(phase.attributes("data-phase")).toBe(first.phase)
    expect(phase.text().trim().length).toBeGreaterThan(0)
    // 点击外链不走进站内详情
    expect(push).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("没有平台链接的赛程条目不渲染成外链", async () => {
    const noLink = entry(1, "无链接赛程", { url: undefined })
    server.use(http.get("/api/contest-calendar", () => json(page([noLink]))))
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-contest-row']").length).toBe(1),
    )
    const rows = wrapper.findAll("[data-testid='home-contest-row']")
    expect(rows[0]!.element.tagName).not.toBe("A")
    expect(rows[0]!.attributes("href")).toBeUndefined()
    expect(rows[0]!.text()).toContain(noLink.title)
    wrapper.unmount()
  })

  it("空态：暂无平台赛程 + 查看赛历跳 /contest-calendar", async () => {
    server.use(http.get("/api/contest-calendar", () => json(page([]))))
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    const calendar = wrapper.find("[data-testid='home-contests-calendar']")
    expect(calendar.exists()).toBe(true)
    await calendar.trigger("click")
    expect(push).toHaveBeenCalledWith("/contest-calendar")
    wrapper.unmount()
  })

  it("失败：错误条可重试", async () => {
    let calls = 0
    const failureDetail = "赛程服务暂时不可用"
    const recovered = entry(1, "恢复后的赛程")
    server.use(
      http.get("/api/contest-calendar", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", failureDetail)
        return json(page([recovered]))
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(failureDetail)
    const retry = wrapper.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(recovered.title))
    expect(calls).toBe(2)
    wrapper.unmount()
  })

  it("KeepAlive 回访：旧赛程保留到新数据返回，刷新期间不出现整卡 LoadingState", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    const oldEntry = entry(1, "旧赛程")
    const newEntry = entry(1, "刷新后的赛程")
    server.use(
      http.get("/api/contest-calendar", async () => {
        calls += 1
        const refreshing = calls > 1
        if (refreshing) await refreshGate
        return json(page([refreshing ? newEntry : oldEntry]))
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(RecentContestsCard)
    await vi.waitFor(() => expect(wrapper.text()).toContain(oldEntry.title))
    expect(calls).toBe(1)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.text()).toContain(oldEntry.title)
    expect(wrapper.text()).not.toContain(newEntry.title)

    releaseRefresh()
    await vi.waitFor(() => expect(wrapper.text()).toContain(newEntry.title))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find("[data-testid='home-contest-row']").text()).toContain(newEntry.title)
    wrapper.unmount()
  })

  it("KeepAlive 回访：上次是空态时，刷新在途仍保留空态且不闪 LoadingState，数据到达后更新", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    const revisitEntry = entry(1, "回访后的赛程")
    server.use(
      http.get("/api/contest-calendar", async () => {
        calls += 1
        if (calls > 1) await refreshGate
        return json(page(calls > 1 ? [revisitEntry] : []))
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(RecentContestsCard)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    const card = wrapper.get('[data-testid="home-contests"]')
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    // 刷新被挂起：卡片仍是同一张空态卡，连隐藏的 LoadingState 都不应挂载
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find("[data-testid='home-contests-calendar']").exists()).toBe(true)
    expect(wrapper.get('[data-testid="home-contests"]').element).toBe(card.element)
    expect(card.find(".card-b").attributes("aria-busy")).toBe("true")

    // 超过 300ms 揭示阈值后仍未揭示任何加载骨架
    await new Promise((resolve) => setTimeout(resolve, 320))
    await nextTick()
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)

    releaseRefresh()
    await vi.waitFor(() => expect(wrapper.text()).toContain(revisitEntry.title))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()
    wrapper.unmount()
  })
})
