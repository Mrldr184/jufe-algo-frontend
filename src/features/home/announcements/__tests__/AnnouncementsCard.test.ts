/**
 * 首页公告卡：加载 / 失败 / 空态 / 有数据。
 * 置顶优先完全依赖后端 is_pinned DESC, created_at DESC 的返回顺序。
 */
import { describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { mount } from "@vue/test-utils"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { bulletinRow, json, pageOf, problemResponse } from "@/test/msw/handlers"
import { mountWithKeepAlive } from "../../__tests__/keepAliveHost"
import AnnouncementsCard from "../AnnouncementsCard.vue"

const PINNED_ID = "01930000-0000-7000-8000-000000000901"
const NORMAL_ID = "01930000-0000-7000-8000-000000000902"

const page = (items: Record<string, unknown>[]) => pageOf(items, "/api/bulletins?limit=3")

const bulletin = (id: string, title: string, isPinned: boolean) =>
  bulletinRow({ id, title, is_pinned: isPinned })

const stubs = {
  RouterLink: { props: ["to"], template: '<a :href="String(to)" v-bind="$attrs"><slot /></a>' },
}

describe("首页公告卡", () => {
  it("加载中显示加载态", async () => {
    server.use(http.get("/api/bulletins", () => json(page([]))))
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
        return json(
          page([
            bulletin(PINNED_ID, "notice-pinned", true),
            bulletin(NORMAL_ID, "notice-normal", false),
          ]),
        )
      }),
    )
    const wrapper = mount(AnnouncementsCard, { global: { stubs } })
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-announcement-row']").length).toBe(2),
    )
    const rows = wrapper.findAll("[data-testid='home-announcement-row']")
    expect(rows[0]!.text()).toContain("notice-pinned")
    expect(rows[0]!.find('[data-testid="pinned-badge"]').exists()).toBe(true)
    expect(rows[1]!.text()).toContain("notice-normal")
    expect(rows[1]!.find('[data-testid="pinned-badge"]').exists()).toBe(false)
    expect(wrapper.find('a[href="/bulletins/' + PINNED_ID + '"]').exists()).toBe(true)
    expect(new URL(requests[0]!).searchParams.get("limit")).toBe("3")
    wrapper.unmount()
  })

  it("空态：还没有公告", async () => {
    server.use(http.get("/api/bulletins", () => json(page([]))))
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
        if (calls === 1) return problemResponse(500, "INTERNAL", "ERR_ANNOUNCEMENTS_DOWN")
        return json(page([bulletin(NORMAL_ID, "notice-recovered", false)]))
      }),
    )
    const wrapper = mount(AnnouncementsCard, { global: { stubs } })
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain("ERR_ANNOUNCEMENTS_DOWN")
    const retry = wrapper.find('[data-testid="error-retry"]')
    await retry.trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='home-announcement-row']")).toHaveLength(1),
    )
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
        return json(
          page([bulletin(NORMAL_ID, refreshing ? "notice-refreshed" : "notice-old", false)]),
        )
      }),
    )
    const { show, wrapper } = mountWithKeepAlive(AnnouncementsCard, { stubs })
    await vi.waitFor(() => expect(wrapper.text()).toContain("notice-old"))
    expect(calls).toBe(1)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)

    show.value = "other"
    await nextTick()
    show.value = "cached"
    await nextTick()

    await vi.waitFor(() => expect(calls).toBe(2))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.text()).toContain("notice-old")
    expect(wrapper.text()).not.toContain("notice-refreshed")

    releaseRefresh()
    await vi.waitFor(() => expect(wrapper.text()).toContain("notice-refreshed"))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find("[data-testid='home-announcement-row']").text()).toContain(
      "notice-refreshed",
    )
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
        return json(page(calls > 1 ? [bulletin(NORMAL_ID, "notice-revisit", false)] : []))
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
    await vi.waitFor(() => expect(wrapper.text()).toContain("notice-revisit"))
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
    expect(card.find(".card-b").attributes("aria-busy")).toBeUndefined()
    wrapper.unmount()
  })
})
