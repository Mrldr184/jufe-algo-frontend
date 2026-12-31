/**
 * 投稿/编辑页：前端校验 / 422 映射 / 学生投稿成功提示 / 编辑回填与会用 PATCH。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import CultureEditorPage from "@/pages/culture/CultureEditorPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const { routeParams, routerPush } = vi.hoisted(() => ({
  routeParams: { id: "" as string },
  routerPush: vi.fn(),
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: routeParams }),
    useRouter: () => ({ push: routerPush, replace: vi.fn() }),
    RouterLink: { template: "<a><slot /></a>" },
  }
})

const ARTICLE_ID = "01930000-0000-7000-8000-000000000941"
const STUDENT = {
  id: "01930000-0000-7000-8000-000000000001",
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  student_id: "2202506853",
  avatar_url: "",
}

const ARTICLE = {
  id: ARTICLE_ID,
  category: "NOTE",
  status: "PENDING",
  title: "线段树入门",
  summary: "一份入门笔记",
  cover_asset_id: null,
  author_id: STUDENT.id,
  author_name: "张三",
  pinned: false,
  published_at: null,
  reject_reason: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: ["线段树"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
  content_md: "## 区间合并\n\n从递归写起。",
  liked: false,
  favorited: false,
}

const mountPage = () =>
  mount(CultureEditorPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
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
    setActivePinia(createPinia())
    routeParams.id = ""
    routerPush.mockClear()
    useAuthStore().setSession({
      user: STUDENT,
      csrf_token: "csrf-token",
      must_change_password: false,
    })
  })

  it("前端校验：空标题/空正文直接拦下，不发请求", async () => {
    let posts = 0
    server.use(
      http.post("/api/culture/articles", () => {
        posts += 1
        return HttpResponse.json(ARTICLE, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await wrapper.find('[data-testid="editor-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="editor-title-error"]').text()).toContain("请输入标题"),
    )
    expect(wrapper.find('[data-testid="editor-content-error"]').text()).toContain("正文不能为空")
    expect(posts).toBe(0)
    wrapper.unmount()
  })

  it("422：服务端校验失败映射到表单错误区，并停在当前页", async () => {
    let posts = 0
    server.use(
      http.post("/api/culture/articles", () => {
        posts += 1
        return problemResponse(422, "UNPROCESSABLE", "标题已存在或包含敏感词。")
      }),
    )
    const wrapper = mountPage()
    await fillMinimum(wrapper)
    await wrapper.find('[data-testid="editor-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="editor-error"]').text()).toContain("敏感词"),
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
        return HttpResponse.json({ ...ARTICLE, id: ARTICLE_ID }, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await fillMinimum(wrapper)
    await wrapper.find('[data-testid="editor-submit"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="editor-success"]').text()).toContain("待审核"),
    )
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
      http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)),
      http.patch("/api/culture/articles/:id", async ({ request }) => {
        patchBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...ARTICLE, title: "线段树入门（修订）" })
      }),
    )
    const wrapper = mountPage()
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
        HttpResponse.json({ ...ARTICLE, author_id: "01930000-0000-7000-8000-000000000099" }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="editor-form"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })
})
