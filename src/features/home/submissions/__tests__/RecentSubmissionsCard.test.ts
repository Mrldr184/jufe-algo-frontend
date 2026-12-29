/**
 * 首页「我的提交」卡：加载 / 失败 / 空态 / 有数据。
 * 最近 5 条（limit=5）按后端提交时间倒序；底部「查看全部」跳 /me/submissions。
 */
import { describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import RecentSubmissionsCard from "../RecentSubmissionsCard.vue"

const USER_ID = "01930000-0000-7000-8000-000000000101"

const submission = (index: number, verdict: string) => ({
  id: "01930000-0000-7000-8000-000000001" + String(100 + index),
  user_id: USER_ID,
  platform: "CODEFORCES",
  problem_key: "190" + String(index) + "A",
  problem_name: "测试题 " + String(index),
  verdict,
  language: "GNU C++17",
  submitted_at: "2026-12-08T0" + String(index) + ":00:00Z",
})

const page = (items: Record<string, unknown>[], excluded: string[] = []) => ({
  items,
  availability: { history_available: excluded.length === 0, excluded_platforms: excluded },
  self: "/api/submissions?limit=5",
  first: "/api/submissions?limit=5",
  prev: null,
  next: null,
  last: "",
})

const stubs = {
  RouterLink: { props: ["to"], template: '<a :href="String(to)" v-bind="$attrs"><slot /></a>' },
}

const items = [
  submission(1, "AC"),
  submission(2, "WRONG_ANSWER"),
  submission(3, "TIME_LIMIT_EXCEEDED"),
  submission(4, "AC"),
  submission(5, "RUNTIME_ERROR"),
]

describe("首页我的提交卡", () => {
  it("加载中显示加载态", async () => {
    server.use(http.get("/api/submissions", () => HttpResponse.json(page([]))))
    const wrapper = mount(RecentSubmissionsCard, { global: { stubs } })
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    // 等请求落地再卸载，避免未完成的请求串到下一个用例的 handler
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    wrapper.unmount()
  })

  it("有数据：最近 5 条按返回顺序渲染，limit=5，底部查看全部跳 /me/submissions", async () => {
    const requests: string[] = []
    server.use(
      http.get("/api/submissions", ({ request }) => {
        requests.push(request.url)
        return HttpResponse.json(page(items))
      }),
    )
    const wrapper = mount(RecentSubmissionsCard, { global: { stubs } })
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-submission-row']").length).toBe(5),
    )
    const rows = wrapper.findAll("[data-testid='home-submission-row']")
    expect(rows[0]!.text()).toContain("1901A")
    expect(rows[4]!.text()).toContain("1905A")
    expect(rows[0]!.find("[data-testid='home-submission-verdict']").text()).toBe("AC")
    expect(rows[1]!.find("[data-testid='home-submission-verdict']").text()).toBe("WA")
    expect(new URL(requests[0]!).searchParams.get("limit")).toBe("5")
    expect(wrapper.find('a[href="/me/submissions"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("空态：还没有提交记录，底部仍可查看全部", async () => {
    server.use(http.get("/api/submissions", () => HttpResponse.json(page([]))))
    const wrapper = mount(RecentSubmissionsCard, { global: { stubs } })
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expect(wrapper.find('a[href="/me/submissions"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("失败：错误条可重试", async () => {
    let calls = 0
    server.use(
      http.get("/api/submissions", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "提交服务暂时不可用")
        return HttpResponse.json(page(items.slice(0, 1)))
      }),
    )
    const wrapper = mount(RecentSubmissionsCard, { global: { stubs } })
    await vi.waitFor(() => expect(wrapper.text()).toContain("提交服务暂时不可用"))
    const retry = wrapper.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-submission-row']").length).toBe(1),
    )
    expect(calls).toBe(2)
    wrapper.unmount()
  })

  it("KeepAlive 回访：旧提交保留到新数据返回，刷新期间不出现整卡 LoadingState", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/submissions", async () => {
        calls += 1
        const refreshing = calls > 1
        if (refreshing) await refreshGate
        return HttpResponse.json(page([submission(refreshing ? 9 : 1, "AC")]))
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(RecentSubmissionsCard, { stubs })
    await vi.waitFor(() => expect(wrapper.text()).toContain("1901A"))
    expect(calls).toBe(1)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.text()).toContain("1901A")
    expect(wrapper.text()).not.toContain("1909A")
    expect(wrapper.find("[data-testid='home-submissions-all']").exists()).toBe(true)

    releaseRefresh()
    await vi.waitFor(() => expect(wrapper.text()).toContain("1909A"))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("1901A")
    expect(wrapper.find("[data-testid='home-submissions-all']").exists()).toBe(true)
    wrapper.unmount()
  })

  it("KeepAlive 回访：上次是空态时，刷新在途仍保留空态且不闪 LoadingState，数据到达后更新", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/submissions", async () => {
        calls += 1
        if (calls > 1) await refreshGate
        return HttpResponse.json(page(calls > 1 ? [submission(9, "AC")] : []))
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(RecentSubmissionsCard, { stubs })
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    const card = wrapper.get('[data-testid="home-submissions"]')
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find("[data-testid='home-submissions-all']").exists()).toBe(true)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.find("[data-testid='home-submissions-all']").exists()).toBe(true)
    expect(wrapper.get('[data-testid="home-submissions"]').element).toBe(card.element)
    expect(card.find(".card-b").attributes("aria-busy")).toBe("true")

    await new Promise((resolve) => setTimeout(resolve, 320))
    await nextTick()
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)

    releaseRefresh()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-submission-row']")).toHaveLength(1),
    )
    expect(wrapper.text()).toContain("1909A")
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()
    wrapper.unmount()
  })
})
