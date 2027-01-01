/**
 * 文化文章详情同路由参数切换（/culture/A → /culture/B）：重新按新 id 请求、旧文章立即清空、
 * 晚到的旧响应不能覆盖当前文章。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick } from "vue"
import { delay, http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, createTestRouter, mountPage, signIn } from "@/test/helpers"
import { problemResponse } from "@/test/msw/handlers"
import CultureDetailPage from "@/pages/culture/CultureDetailPage.vue"

const STUDENT_ID = "01930000-0000-7000-8000-000000000001"

const articleOf = (id: string, title: string, body: string) => ({
  id,
  category: "NOTE",
  status: "PUBLISHED",
  title,
  summary: "从建模到实现。",
  cover_asset_id: null,
  author_id: STUDENT_ID,
  author_name: "张三",
  pinned: false,
  published_at: "2026-12-08T10:00:00Z",
  reject_reason: null,
  view_count: 58,
  like_count: 2,
  favorite_count: 1,
  tags: ["图论"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
  content_md: body,
  liked: false,
  favorited: false,
})

const ARTICLE_A = articleOf(
  "01930000-0000-7000-8000-000000000921",
  "文章 A：图论建模",
  "# 文章 A 正文\n\n先把问题抽象成图。",
)
const ARTICLE_B = articleOf(
  "01930000-0000-7000-8000-000000000922",
  "文章 B：动态规划",
  "# 文章 B 正文\n\n先找状态与转移。",
)

const buildRouter = (path: string) =>
  createTestRouter(
    [
      { path: "/culture", component: { template: "<div />" } },
      { path: "/culture/:id/edit", component: { template: "<div />" } },
      { path: "/culture/:id", component: { template: "<div />" } },
    ],
    path,
  )

const serveArticles = (options: { aDelay?: number; bDelay?: number } = {}): string[] => {
  const seen: string[] = []
  server.use(
    http.get("/api/culture/articles/:id", async ({ params }) => {
      const id = String(params.id)
      seen.push(id)
      if (id === ARTICLE_A.id) {
        if (options.aDelay) await delay(options.aDelay)
        return HttpResponse.json(ARTICLE_A)
      }
      if (id === ARTICLE_B.id) {
        if (options.bDelay) await delay(options.bDelay)
        return HttpResponse.json(ARTICLE_B)
      }
      return problemResponse(404, "NOT_FOUND", "文章不存在。")
    }),
  )
  return seen
}

describe("文化详情：同路由参数切换", () => {
  beforeEach(() => {
    createTestPinia()
    signIn("STUDENT", {
      user: { id: STUDENT_ID, student_id: "2202506853" },
      csrfToken: "csrf-token",
    })
  })

  it("A→B：切换瞬间旧文章立即消失，重新请求 B 并只显示 B", async () => {
    const seen = serveArticles({ bDelay: 60 })
    const router = await buildRouter("/culture/" + ARTICLE_A.id)
    const wrapper = mountPage(CultureDetailPage, { router })
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE_A.title))
    expect(wrapper.text()).not.toContain(ARTICLE_B.title)

    await router.push("/culture/" + ARTICLE_B.id)
    await nextTick()
    expect(wrapper.text()).not.toContain(ARTICLE_A.title)
    expect(wrapper.text()).not.toContain("先把问题抽象成图")

    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE_B.title))
    expect(wrapper.text()).toContain("先找状态与转移")
    expect(wrapper.text()).not.toContain(ARTICLE_A.title)
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(wrapper.text()).toContain(ARTICLE_B.title)
    expect(wrapper.text()).not.toContain(ARTICLE_A.title)
    expect(seen).toEqual([ARTICLE_A.id, ARTICLE_B.id])
    wrapper.unmount()
  })

  it("A 先发后回：B 已显示后，晚到的 A 响应被丢弃", async () => {
    const seen = serveArticles({ aDelay: 140, bDelay: 10 })
    const router = await buildRouter("/culture/" + ARTICLE_A.id)
    const wrapper = mountPage(CultureDetailPage, { router })
    await vi.waitFor(() => expect(seen).toContain(ARTICLE_A.id))

    await router.push("/culture/" + ARTICLE_B.id)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE_B.title))
    expect(wrapper.text()).not.toContain(ARTICLE_A.title)

    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(wrapper.text()).toContain(ARTICLE_B.title)
    expect(wrapper.text()).not.toContain(ARTICLE_A.title)
    expect(seen).toEqual([ARTICLE_A.id, ARTICLE_B.id])
    wrapper.unmount()
  })

  it("切到不存在的文章：显示 404 空态，不保留上一文章", async () => {
    serveArticles()
    const router = await buildRouter("/culture/" + ARTICLE_A.id)
    const wrapper = mountPage(CultureDetailPage, { router })
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE_A.title))

    await router.push("/culture/missing")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="detail-not-found"]').exists()).toBe(true),
    )
    expect(wrapper.text()).not.toContain(ARTICLE_A.title)
    wrapper.unmount()
  })
})
