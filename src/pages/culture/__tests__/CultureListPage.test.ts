/**
 * 文化列表页：正常渲染 / 栏目切换 / 空态 / 错误态 / 加载更多。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountPage, signIn } from "@/test/helpers"
import {
  cultureArticle,
  json,
  pageOf as pageWith,
  problemResponse,
  STUDENT_USER as STUDENT,
} from "@/test/msw/handlers"
import CultureListPage from "@/pages/culture/CultureListPage.vue"

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, { push: routerPush })
})

const ARTICLE = cultureArticle({ pinned: true })

const ARTICLE_2 = cultureArticle({
  id: "01930000-0000-7000-8000-000000000912",
  title: "社团秋季招新回顾",
  category: "NEWS",
  like_count: 7,
  tags: ["招新"],
})

const CATEGORY_LABELS: Record<string, string> = { NOTE: "题解心得" }

const pageOf = (items: unknown[], next: string | null = null) =>
  pageWith(items, "/api/culture/articles?limit=20", { next })

describe("文化列表页（W5-09）", () => {
  beforeEach(() => {
    createTestPinia()
    signIn("STUDENT", { user: STUDENT, csrfToken: "csrf-token" })
  })

  it("正常：置顶徽章、作者/时间（Asia/Shanghai）/点赞数/标签都渲染", async () => {
    const categories: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        const url = new URL(request.url)
        categories.push(url.searchParams.get("category"))
        return json(pageOf([ARTICLE, ARTICLE_2]))
      }),
    )
    const wrapper = mountPage(CultureListPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))

    const cards = wrapper.findAll('[data-testid="culture-card"]')
    expect(cards).toHaveLength(2)
    expect(wrapper.find('[data-testid="card-pinned"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(ARTICLE.author_name)
    // 2026-12-08T10:00:00Z → 北京时间 18:00
    expect(wrapper.text()).toContain("2026-12-08 18:00")
    expect(cards[0]!.get('[data-testid="card-likes"]').text()).toContain(String(ARTICLE.like_count))
    expect(wrapper.text()).toContain(ARTICLE.tags[0])
    expect(wrapper.text()).toContain(CATEGORY_LABELS[ARTICLE.category]!)
    expect(categories).toEqual([null])
    wrapper.unmount()
  })

  it("栏目切换：点「新闻活动」重新按 category 查询", async () => {
    const categories: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        const url = new URL(request.url)
        categories.push(url.searchParams.get("category"))
        return json(pageOf(url.searchParams.get("category") ? [ARTICLE_2] : [ARTICLE]))
      }),
    )
    const wrapper = mountPage(CultureListPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    await wrapper.find('[data-testid="culture-tab-NEWS"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE_2.title))
    expect(categories).toEqual([null, "NEWS"])
    expect(wrapper.text()).not.toContain(ARTICLE.title)
    wrapper.unmount()
  })

  it("空态：栏目下没有文章时给出原因与投稿动作", async () => {
    server.use(http.get("/api/culture/articles", () => json(pageOf([]))))
    const wrapper = mountPage(CultureListPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="culture-empty"]').exists()).toBe(true),
    )
    const empty = wrapper.find('[data-testid="culture-empty"]')
    expect(empty.exists()).toBe(true)
    expect(empty.find("button").exists()).toBe(true)
    wrapper.unmount()
  })

  it("错误态：500 → ErrorState 展示 problem.detail 并可重试", async () => {
    let count = 0
    const loadFailure = "文章服务暂时不可用。"
    server.use(
      http.get("/api/culture/articles", () => {
        count += 1
        return count === 1 ? problemResponse(500, "INTERNAL", loadFailure) : json(pageOf([ARTICLE]))
      }),
    )
    const wrapper = mountPage(CultureListPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.text()).toContain(loadFailure)
    const retry = wrapper.find('[data-testid="error-retry"]')
    expect(retry).toBeTruthy()
    await retry!.trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(count).toBe(2)
    wrapper.unmount()
  })

  it("加载更多：按上一页 next 的 cursor 取下一页并追加", async () => {
    const cursorSeen: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        const url = new URL(request.url)
        cursorSeen.push(url.searchParams.get("cursor"))
        const cursor = url.searchParams.get("cursor")
        return json(
          cursor
            ? pageOf([ARTICLE_2])
            : pageOf([ARTICLE], "/api/culture/articles?limit=20&cursor=page2"),
        )
      }),
    )
    const wrapper = mountPage(CultureListPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    await wrapper.find('[data-testid="culture-load-more"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="culture-card"]')).toHaveLength(2))
    expect(cursorSeen).toEqual([null, "page2"])
    // 已到末页：加载更多按钮消失
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="culture-load-more"]').exists()).toBe(false),
    )
    wrapper.unmount()
  })

  it("staff 可见审核台入口；学生不可见", async () => {
    server.use(http.get("/api/culture/articles", () => json(pageOf([ARTICLE]))))
    const wrapper = mountPage(CultureListPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="culture-review-link"]').exists()).toBe(false)

    signIn("ASSISTANT", {
      user: { ...STUDENT, id: "01930000-0000-7000-8000-000000000002" },
      csrfToken: "csrf-token",
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="culture-review-link"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
