/**
 * P12 我的收藏（W7-R35）：服务端列表 favorited=me 的五态与游标翻页。
 *
 * 数据源是 GET /api/culture/articles?favorited=me。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import FavoritesPage from "@/pages/favorites/FavoritesPage.vue"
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
  pinned: false,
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
  tags: ["招新"],
}

const pageOf = (items: unknown[], next: string | null = null) => ({
  items,
  self: "/api/culture/articles?limit=20&favorited=me",
  first: "/api/culture/articles?limit=20&favorited=me",
  prev: null,
  next,
  last: "/api/culture/articles?limit=20&favorited=me",
})

const mountPage = () =>
  mount(FavoritesPage, {
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const seed = () => {
  useAuthStore().setSession({
    user: STUDENT as never,
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

describe("我的收藏 /me/favorites（W7-R35 服务端列表）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerPush.mockClear()
  })

  it("有数据：请求带 favorited=me，渲染服务端收藏卡片", async () => {
    seed()
    const searches: string[] = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        searches.push(new URL(request.url).search)
        return HttpResponse.json(pageOf([ARTICLE]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))

    expect(searches[0]).toContain("favorited=me")
    expect(wrapper.findAll('[data-testid="culture-card"]')).toHaveLength(1)
    expect(wrapper.find('[data-testid="favorites-list"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("空态：没有收藏时给出 EmptyState 与去文化天地入口", async () => {
    seed()
    server.use(http.get("/api/culture/articles", () => HttpResponse.json(pageOf([]))))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="favorites-empty"]').exists()).toBe(true),
    )
    await wrapper.find('[data-testid="favorites-empty-action"]').trigger("click")
    expect(routerPush).toHaveBeenCalledWith("/culture")
    wrapper.unmount()
  })

  it("翻页：按上一页 next 的 cursor 取下一页并追加，末页收起按钮", async () => {
    seed()
    const cursors: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        const url = new URL(request.url)
        const cursor = url.searchParams.get("cursor")
        cursors.push(cursor)
        expect(url.searchParams.get("favorited")).toBe("me")
        return HttpResponse.json(
          cursor
            ? pageOf([ARTICLE_2])
            : pageOf([ARTICLE], "/api/culture/articles?limit=20&favorited=me&cursor=page2"),
        )
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))

    await wrapper.find('[data-testid="favorites-load-more"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="culture-card"]')).toHaveLength(2))
    expect(cursors).toEqual([null, "page2"])
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="favorites-load-more"]').exists()).toBe(false),
    )
    expect(wrapper.text()).toContain("已经到底了")
    wrapper.unmount()
  })

  it("错误态：500 展示 problem.detail，重试成功后恢复列表", async () => {
    seed()
    let count = 0
    server.use(
      http.get("/api/culture/articles", () => {
        count += 1
        return count === 1
          ? problemResponse(500, "INTERNAL", "收藏服务暂时不可用。")
          : HttpResponse.json(pageOf([ARTICLE]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("收藏服务暂时不可用"))
    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(count).toBe(2)
    wrapper.unmount()
  })

  it("无权限：未登录时不发请求，直接给 NoPermission", async () => {
    const seen: string[] = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        seen.push(request.url)
        return HttpResponse.json(pageOf([]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("登录后才能查看自己的收藏"))
    expect(seen).toHaveLength(0)
    wrapper.unmount()
  })
})
