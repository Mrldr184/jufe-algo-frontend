/**
 * 首页「平台最近比赛」卡：加载 / 失败 / 空态 / 有数据。
 * 数据源是平台赛历（/api/contest-calendar），行是平台外链（新窗口），不再进站内详情。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import RecentContestsCard from "../RecentContestsCard.vue"

const { push } = vi.hoisted(() => ({ push: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return { ...actual, useRouter: () => ({ push }) }
})

const entry = (index: number, title: string, overrides: Record<string, unknown> = {}) => ({
  id: "01930000-0000-7000-8000-000000002" + String(100 + index),
  platform: "CODEFORCES",
  external_contest_id: String(1900 + index),
  title,
  url: "https://codeforces.com/contest/" + String(1900 + index),
  start_at: "2026-12-1" + String(index) + "T12:00:00Z",
  end_at: "2026-12-11T14:15:00Z",
  duration_seconds: 7200,
  phase: "UPCOMING",
  ...overrides,
})

const page = (items: Record<string, unknown>[]) => ({
  items,
  self: "/api/contest-calendar?limit=3",
  first: "/api/contest-calendar?limit=3",
  prev: null,
  next: null,
  last: "",
})

const mountCard = () => mount(RecentContestsCard)

describe("首页平台最近比赛卡", () => {
  beforeEach(() => {
    push.mockClear()
  })

  it("加载中显示加载态", async () => {
    server.use(http.get("/api/contest-calendar", () => HttpResponse.json(page([]))))
    const wrapper = mountCard()
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    // 等请求落地再卸载，避免未完成的请求串到下一个用例的 handler
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    wrapper.unmount()
  })

  it("有赛程：请求带 limit=3 与 from，渲染 3 条平台外链", async () => {
    const requests: URL[] = []
    server.use(
      http.get("/api/contest-calendar", ({ request }) => {
        requests.push(new URL(request.url))
        return HttpResponse.json(page([entry(1, "第一场"), entry(2, "第二场"), entry(3, "第三场")]))
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-contest-row']").length).toBe(3),
    )
    const rows = wrapper.findAll("[data-testid='home-contest-row']")

    expect(requests[0]?.searchParams.get("limit")).toBe("3")
    const from = requests[0]?.searchParams.get("from") ?? ""
    expect(Number.isNaN(Date.parse(from)), "from 应是 RFC3339 时间").toBe(false)

    expect(rows[0]!.element.tagName).toBe("A")
    expect(rows[0]!.attributes("href")).toBe("https://codeforces.com/contest/1901")
    expect(rows[0]!.attributes("target")).toBe("_blank")
    expect(rows[0]!.attributes("rel")).toContain("noopener")
    expect(rows[0]!.attributes("rel")).toContain("noreferrer")

    expect(wrapper.text()).toContain("第一场")
    expect(wrapper.text()).toContain("CodeForces")
    expect(wrapper.text()).toContain("未开始")
    // 点击外链不走进站内详情
    expect(push).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("没有平台链接的赛程条目不渲染成外链", async () => {
    server.use(
      http.get("/api/contest-calendar", () =>
        HttpResponse.json(page([entry(1, "无链接赛程", { url: undefined })])),
      ),
    )
    const wrapper = mountCard()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-contest-row']").length).toBe(1),
    )
    const rows = wrapper.findAll("[data-testid='home-contest-row']")
    expect(rows[0]!.element.tagName).not.toBe("A")
    expect(rows[0]!.attributes("href")).toBeUndefined()
    expect(wrapper.text()).toContain("无链接赛程")
    wrapper.unmount()
  })

  it("空态：暂无平台赛程 + 查看赛历跳 /contest-calendar", async () => {
    server.use(http.get("/api/contest-calendar", () => HttpResponse.json(page([]))))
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
    server.use(
      http.get("/api/contest-calendar", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "赛程服务暂时不可用")
        return HttpResponse.json(page([entry(1, "恢复后的赛程")]))
      }),
    )
    const wrapper = mountCard()
    await vi.waitFor(() => expect(wrapper.text()).toContain("赛程服务暂时不可用"))
    const retry = wrapper.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("恢复后的赛程"))
    expect(calls).toBe(2)
    wrapper.unmount()
  })

  it("KeepAlive 回访：旧赛程保留到新数据返回，刷新期间不出现整卡 LoadingState", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/contest-calendar", async () => {
        calls += 1
        const refreshing = calls > 1
        if (refreshing) await refreshGate
        return HttpResponse.json(page([entry(1, refreshing ? "刷新后的赛程" : "旧赛程")]))
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(RecentContestsCard)
    await vi.waitFor(() => expect(wrapper.text()).toContain("旧赛程"))
    expect(calls).toBe(1)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.text()).toContain("旧赛程")
    expect(wrapper.text()).not.toContain("刷新后的赛程")

    releaseRefresh()
    await vi.waitFor(() => expect(wrapper.text()).toContain("刷新后的赛程"))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find("[data-testid='home-contest-row']").text()).toContain("刷新后的赛程")
    wrapper.unmount()
  })

  it("KeepAlive 回访：上次是空态时，刷新在途仍保留空态且不闪 LoadingState，数据到达后更新", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/contest-calendar", async () => {
        calls += 1
        if (calls > 1) await refreshGate
        return HttpResponse.json(page(calls > 1 ? [entry(1, "回访后的赛程")] : []))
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
    await vi.waitFor(() => expect(wrapper.text()).toContain("回访后的赛程"))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()
    wrapper.unmount()
  })
})
