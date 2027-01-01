/**
 * 投稿/编辑页：前端校验 / 422 映射 / 学生投稿成功提示 / 编辑回填与会用 PATCH。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountPage, signIn } from "@/test/helpers"
import {
  cultureArticleDetail,
  json,
  problemResponse,
  STUDENT_USER as STUDENT,
} from "@/test/msw/handlers"
import CultureEditorPage from "@/pages/culture/CultureEditorPage.vue"

const { routeParams, routerPush } = vi.hoisted(() => ({
  routeParams: { id: "" as string },
  routerPush: vi.fn(),
}))

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    push: routerPush,
    route: () => ({ params: routeParams }),
  })
})

const ARTICLE_ID = "01930000-0000-7000-8000-000000000941"
const ARTICLE = cultureArticleDetail({
  id: ARTICLE_ID,
  status: "PENDING",
  title: "线段树入门",
  summary: "一份入门笔记",
  published_at: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: ["线段树"],
  content_md: "## 区间合并\n\n从递归写起。",
})

/** 等 MSW/连接清理完成再 unmount，避免环境 teardown 时把在途请求记成 unhandled abort */
const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 30))
}

const fillMinimum = async (wrapper: ReturnType<typeof mountPage>): Promise<void> => {
  await wrapper.find('[data-testid="editor-title"]').setValue("线段树入门")
  await wrapper.find('[data-testid="markdown-editor"]').setValue("## 区间合并\n\n从递归写起。")
}

describe("文化投稿/编辑页（W5-09）", () => {
  beforeEach(() => {
    createTestPinia()
    routeParams.id = ""
    routerPush.mockClear()
    signIn("STUDENT", { user: STUDENT, csrfToken: "csrf-token" })
  })

  it("前端校验：空标题/空正文直接拦下，不发请求", async () => {
    let posts = 0
    server.use(
      http.post("/api/culture/articles", () => {
        posts += 1
        return json(ARTICLE, { status: 201 })
      }),
    )
    const wrapper = mountPage(CultureEditorPage)
    await wrapper.find('[data-testid="editor-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="editor-title-error"]').exists()).toBe(true),
    )
    expect(wrapper.get('[data-testid="editor-title-error"]').text().trim().length).toBeGreaterThan(
      0,
    )
    expect(
      wrapper.get('[data-testid="editor-content-error"]').text().trim().length,
    ).toBeGreaterThan(0)
    expect(posts).toBe(0)
    wrapper.unmount()
  })

  it("422：服务端校验失败映射到表单错误区，并停在当前页", async () => {
    let posts = 0
    const invalidDetail = "标题已存在或包含敏感词。"
    server.use(
      http.post("/api/culture/articles", () => {
        posts += 1
        return problemResponse(422, "UNPROCESSABLE", invalidDetail)
      }),
    )
    const wrapper = mountPage(CultureEditorPage)
    await fillMinimum(wrapper)
    await wrapper.find('[data-testid="editor-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="editor-error"]').text()).toContain(invalidDetail),
    )
    expect(posts).toBe(1)
    expect(routerPush).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("学生投稿成功：POST 带正确 body，提示待审核并跳详情", async () => {
    let body: Record<string, unknown> | null = null
    server.use(
      http.post("/api/culture/articles", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        return json({ ...ARTICLE, id: ARTICLE_ID }, { status: 201 })
      }),
    )
    const wrapper = mountPage(CultureEditorPage)
    await fillMinimum(wrapper)
    await wrapper.find('[data-testid="editor-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="editor-success"]').exists()).toBe(true),
    )
    expect(wrapper.get('[data-testid="editor-success"]').text().trim().length).toBeGreaterThan(0)
    expect(body).toMatchObject({
      category: "NEWS",
      title: "线段树入门",
      content_md: expect.stringContaining("区间合并"),
    })
    expect(body).not.toHaveProperty("status")
    expect(routerPush).toHaveBeenCalledWith("/culture/" + ARTICLE_ID)
    await settle()
    wrapper.unmount()
  })

  it("编辑：回填已有文章，保存只 PATCH 内容字段（不带 category/status）", async () => {
    routeParams.id = ARTICLE_ID
    let patchBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/culture/articles/:id", () => json(ARTICLE)),
      http.patch("/api/culture/articles/:id", async ({ request }) => {
        patchBody = (await request.json()) as Record<string, unknown>
        return json({ ...ARTICLE, title: "线段树入门（修订）" })
      }),
    )
    const wrapper = mountPage(CultureEditorPage)
    await vi.waitFor(() =>
      expect((wrapper.find('[data-testid="editor-title"]').element as HTMLInputElement).value).toBe(
        ARTICLE.title,
      ),
    )
    expect(wrapper.find('[data-testid="editor-reject"]').exists()).toBe(false)
    await wrapper.find('[data-testid="editor-title"]').setValue("线段树入门（修订）")
    await wrapper.find('[data-testid="editor-submit"]').trigger("click")
    await vi.waitFor(() => expect(patchBody).toBeTruthy())
    expect(patchBody).toMatchObject({ title: "线段树入门（修订）" })
    expect(patchBody).not.toHaveProperty("category")
    expect(patchBody).not.toHaveProperty("status")
    expect(patchBody).not.toHaveProperty("pinned")
    await settle()
    wrapper.unmount()
  })

  it("编辑他人文章且非 staff：无权限态（不渲染表单）", async () => {
    routeParams.id = ARTICLE_ID
    server.use(
      http.get("/api/culture/articles/:id", () =>
        json({ ...ARTICLE, author_id: "01930000-0000-7000-8000-000000000099" }),
      ),
    )
    const wrapper = mountPage(CultureEditorPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="editor-form"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })
})
