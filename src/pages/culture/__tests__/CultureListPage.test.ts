/**
 * 文化列表页（W5-09）：正常渲染 / 栏目切换 / 空态 / 错误态 / 加载更多。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import CultureListPage from "@/pages/culture/CultureListPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: routerPush, replace: vi.fn() }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const STUDENT = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}

const ARTICLE = {
  id: "01930000-0000-7000-8000-000000000911",
  category: "NOTE",
  status: "PUBLISHED",
  title: "线段树入门：从递归到迭代",
  summary: "把区间操作拆成可合并的标记，配合两道例题。",
  cover_asset_id: null,
  author_id: STUDENT.id,
  author_name: "张三",
  pinned: true,
  published_at: "2026-12-08T10:00:00Z",
  reject_reason: null,
  view_count: 128,
  like_count: 42,
  favorite_count: 3,
  tags: ["线段树", "题解"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
}

const ARTICLE_2 = {
  ...ARTICLE,
  id: "01930000-0000-7000-8000-000000000912",
  title: "社团秋季招新回顾",
  category: "NEWS",
  pinned: false,
  like_count: 7,
  tags: ["招新"],
}

const pageOf = (items: unknown[], next: string | null = null) => ({
  items,
  self: "/api/culture/articles?limit=20",
  first: "/api/culture/articles?limit=20",
  prev: null,
  next,
  last: "",
})

const mountPage = () =>
  mount(CultureListPage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

describe("文化列表页（W5-09）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAuthStore().setSession({
      user: STUDENT,
      csrf_token: "csrf-token",
      must_change_password: false,
    })
  })

  it("正常：置顶徽章、作者/时间（Asia/Shanghai）/点赞数/标签都渲染", async () => {
    const categories: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        const url = new URL(request.url)
        categories.push(url.searchParams.get("category"))
        return HttpResponse.json(pageOf([ARTICLE, ARTICLE_2]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))

    expect(wrapper.findAll('[data-testid="culture-card"]')).toHaveLength(2)
    expect(wrapper.find('[data-testid="card-pinned"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("张三")
    // 2026-12-08T10:00:00Z → 北京时间 18:00
    expect(wrapper.text()).toContain("2026-12-08 18:00")
    expect(wrapper.text()).toContain("点赞 42")
    expect(wrapper.text()).toContain("线段树")
    expect(wrapper.text()).toContain("题解心得")
    expect(categories).toEqual([null])
    wrapper.unmount()
  })

  it("栏目切换：点「新闻活动」重新按 category 查询", async () => {
    const categories: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        const url = new URL(request.url)
        categories.push(url.searchParams.get("category"))
        return HttpResponse.json(pageOf(url.searchParams.get("category") ? [ARTICLE_2] : [ARTICLE]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    await wrapper.find('[data-testid="culture-tab-NEWS"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE_2.title))
    expect(categories).toEqual([null, "NEWS"])
    expect(wrapper.text()).not.toContain(ARTICLE.title)
    wrapper.unmount()
  })

  it("空态：栏目下没有文章时给出原因与投稿动作", async () => {
    server.use(http.get("/api/culture/articles", () => HttpResponse.json(pageOf([]))))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="culture-empty"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="culture-empty"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("去投稿")
    wrapper.unmount()
  })

  it("错误态：500 → ErrorState 展示 problem.detail 并可重试", async () => {
    let count = 0
    server.use(
      http.get("/api/culture/articles", () => {
        count += 1
        return count === 1
          ? problemResponse(500, "INTERNAL", "文章服务暂时不可用。")
          : HttpResponse.json(pageOf([ARTICLE]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("文章服务暂时不可用"))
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
        return HttpResponse.json(
          cursor
            ? pageOf([ARTICLE_2])
            : pageOf([ARTICLE], "/api/culture/articles?limit=20&cursor=page2"),
        )
      }),
    )
    const wrapper = mountPage()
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
    server.use(http.get("/api/culture/articles", () => HttpResponse.json(pageOf([ARTICLE]))))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="culture-review-link"]').exists()).toBe(false)

    useAuthStore().setSession({
      user: { ...STUDENT, id: "01930000-0000-7000-8000-000000000002", role: "ASSISTANT" },
      csrf_token: "csrf-token",
      must_change_password: false,
    })
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="culture-review-link"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
