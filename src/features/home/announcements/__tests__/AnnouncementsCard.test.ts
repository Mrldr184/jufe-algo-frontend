/**
 * 首页公告卡：加载 / 失败 / 空态 / 有数据。
 * 置顶优先完全依赖后端 is_pinned DESC, created_at DESC 的返回顺序。
 */
import { describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import AnnouncementsCard from "../AnnouncementsCard.vue"

const PINNED_ID = "01930000-0000-7000-8000-000000000901"
const NORMAL_ID = "01930000-0000-7000-8000-000000000902"

const page = (items: Record<string, unknown>[]) => ({
  items,
  self: "/api/bulletins?limit=3",
  first: "/api/bulletins?limit=3",
  prev: null,
  next: null,
  last: "",
})

const bulletin = (id: string, title: string, isPinned: boolean) => ({
  id,
  title,
  is_pinned: isPinned,
  author_id: "01930000-0000-7000-8000-000000000102",
  author_name: "李老师",
  created_at: "2026-12-08T02:00:00Z",
  updated_at: "2026-12-08T02:00:00Z",
})

const stubs = {
  RouterLink: { props: ["to"], template: '<a :href="String(to)" v-bind="$attrs"><slot /></a>' },
}

describe("首页公告卡", () => {
  it("加载中显示加载态", async () => {
    server.use(http.get("/api/bulletins", () => HttpResponse.json(page([]))))
    const wrapper = mount(AnnouncementsCard, { global: { stubs } })
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    // 等请求落地再卸载，避免未完成的请求串到下一个用例的 handler
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    wrapper.unmount()
  })

  it("有数据：按后端顺序渲染、置顶标记、点击进详情、limit=3", async () => {
    const requests: string[] = []
    server.use(
      http.get("/api/bulletins", ({ request }) => {
        requests.push(request.url)
        return HttpResponse.json(
          page([bulletin(PINNED_ID, "置顶公告", true), bulletin(NORMAL_ID, "普通公告", false)]),
        )
      }),
    )
    const wrapper = mount(AnnouncementsCard, { global: { stubs } })
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-announcement-row']").length).toBe(2),
    )
    const rows = wrapper.findAll("[data-testid='home-announcement-row']")
    expect(rows[0]!.text()).toContain("置顶公告")
    expect(rows[0]!.text()).toContain("置顶")
    expect(rows[1]!.text()).toContain("普通公告")
    expect(rows[1]!.text()).not.toContain("置顶")
    expect(wrapper.find('a[href="/bulletins/' + PINNED_ID + '"]').exists()).toBe(true)
    expect(new URL(requests[0]!).searchParams.get("limit")).toBe("3")
    wrapper.unmount()
  })

  it("空态：还没有公告", async () => {
    server.use(http.get("/api/bulletins", () => HttpResponse.json(page([]))))
    const wrapper = mount(AnnouncementsCard, { global: { stubs } })
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expect(wrapper.find("[data-testid='home-announcements-list']").exists()).toBe(false)
    wrapper.unmount()
  })

  it("失败：错误条可重试", async () => {
    let calls = 0
    server.use(
      http.get("/api/bulletins", () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "公告服务暂时不可用")
        return HttpResponse.json(page([bulletin(NORMAL_ID, "恢复后的公告", false)]))
      }),
    )
    const wrapper = mount(AnnouncementsCard, { global: { stubs } })
    await vi.waitFor(() => expect(wrapper.text()).toContain("公告服务暂时不可用"))
    const retry = wrapper.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("恢复后的公告"))
    expect(calls).toBe(2)
    wrapper.unmount()
  })

  it("KeepAlive 回访：旧公告保留到新数据返回，刷新期间不出现整卡 LoadingState", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/bulletins", async () => {
        calls += 1
        const refreshing = calls > 1
        if (refreshing) await refreshGate
        return HttpResponse.json(
          page([bulletin(NORMAL_ID, refreshing ? "刷新后的公告" : "旧公告", false)]),
        )
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(AnnouncementsCard, { stubs })
    await vi.waitFor(() => expect(wrapper.text()).toContain("旧公告"))
    expect(calls).toBe(1)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.text()).toContain("旧公告")
    expect(wrapper.text()).not.toContain("刷新后的公告")

    releaseRefresh()
    await vi.waitFor(() => expect(wrapper.text()).toContain("刷新后的公告"))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find("[data-testid='home-announcement-row']").text()).toContain("刷新后的公告")
    wrapper.unmount()
  })

  it("KeepAlive 回访：上次是空态时，刷新在途仍保留空态且不闪 LoadingState，数据到达后更新", async () => {
    let calls = 0
    let releaseRefresh: () => void = () => {}
    const refreshGate = new Promise<void>((resolve) => {
      releaseRefresh = resolve
    })
    server.use(
      http.get("/api/bulletins", async () => {
        calls += 1
        if (calls > 1) await refreshGate
        return HttpResponse.json(
          page(calls > 1 ? [bulletin(NORMAL_ID, "回访后的公告", false)] : []),
        )
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(AnnouncementsCard, { stubs })
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    const card = wrapper.get('[data-testid="home-announcements"]')
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="home-announcements"]').element).toBe(card.element)
    expect(card.find(".card-b").attributes("aria-busy")).toBe("true")

    await new Promise((resolve) => setTimeout(resolve, 320))
    await nextTick()
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)

    releaseRefresh()
    await vi.waitFor(() => expect(wrapper.text()).toContain("回访后的公告"))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()
    wrapper.unmount()
  })
})
