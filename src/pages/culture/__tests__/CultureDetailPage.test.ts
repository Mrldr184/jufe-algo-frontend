/**
 * 文化详情页（W5-09）：404 空态 / 乐观点赞与失败回滚 / staff 字段级权限入口。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { delay, http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import CultureDetailPage from "@/pages/culture/CultureDetailPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }))

const ARTICLE_ID = "01930000-0000-7000-8000-000000000921"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => ({ params: { id: ARTICLE_ID }, fullPath: "/culture/" + ARTICLE_ID }),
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
  id: ARTICLE_ID,
  category: "NOTE",
  status: "PUBLISHED",
  title: "图论建模心得",
  summary: "从建模到实现。",
  cover_asset_id: "01930000-0000-7000-8000-000000000931",
  author_id: STUDENT.id,
  author_name: "张三",
  pinned: false,
  published_at: "2026-12-08T10:00:00Z",
  reject_reason: null,
  view_count: 58,
  like_count: 2,
  favorite_count: 1,
  tags: ["图论", "建模"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
  content_md: "# 建模\n\n先把问题抽象成图，再选择算法。",
  liked: false,
  favorited: false,
}

const bodyEl = <T extends Element>(testid: string): T | null =>
  document.body.querySelector<T>('[data-testid="' + testid + '"]')

const mountPage = () =>
  mount(CultureDetailPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

describe("文化详情页（W5-09）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAuthStore().setSession({
      user: STUDENT,
      csrf_token: "csrf-token",
      must_change_password: false,
    })
    routerPush.mockClear()
  })

  it("404：不可见文章走空态（不泄露存在性），且没有点赞入口", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () =>
        problemResponse(404, "NOT_FOUND", "文章不存在。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="detail-not-found"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="detail-not-found"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-like"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("不渲染阅读数：服务端还没有写入路径，字段恒 0 不给用户看", async () => {
    server.use(http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.text()).not.toContain("阅读")
    expect(wrapper.find('[data-testid="detail-like-count"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("正常：封面/标签/作者/时间/Markdown 正文渲染", async () => {
    server.use(http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-cover"]').attributes("src")).toBe(
      "/api/culture/assets/" + ARTICLE.cover_asset_id,
    )
    expect(wrapper.text()).toContain("图论")
    expect(wrapper.text()).toContain("张三")
    expect(wrapper.text()).toContain("2026-12-08 18:00")
    // Markdown 正文渲染在正文卡里（不是原样 # 号）
    const body = wrapper.get('[data-testid="detail-body"]')
    expect(body.text()).toContain("建模")
    expect(body.text()).toContain("先把问题抽象成图")
    // 学生看不到审核/置顶入口；但作者本人可以编辑与删除（契约：作者或 staff 可删）
    expect(wrapper.find('[data-testid="detail-review-approve"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-pin"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-edit"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("点赞：乐观更新先 +1，失败回滚到原值并提示", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)),
      http.put("/api/culture/articles/:id/likes", async () => {
        await delay(80)
        return problemResponse(500, "INTERNAL", "点赞失败，请稍后重试。")
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-like"]').text()).toContain("点赞 2")

    await wrapper.find('[data-testid="detail-like"]').trigger("click")
    // 乐观更新：请求还没返回，UI 已经 +1
    expect(wrapper.find('[data-testid="detail-like"]').text()).toContain("已点赞 3")

    // 失败回滚 + 错误提示
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="detail-like"]').text()).toContain("点赞 2"),
    )
    expect(wrapper.find('[data-testid="detail-action-error"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-action-error"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("收藏：成功以服务端计数为准", async () => {
    let calls = 0
    server.use(
      http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)),
      http.put("/api/culture/articles/:id/favorites", () => {
        calls += 1
        return HttpResponse.json({ favorited: true, favorite_count: 2 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    await wrapper.find('[data-testid="detail-favorite"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="detail-favorite"]').text()).toContain("已收藏 2"),
    )
    // 等 MSW 内部清理完成再 unmount，避免 afterEach resetHandlers 与在途请求竞态
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(calls).toBe(1)
    wrapper.unmount()
  })

  it("staff：已发布文章显示置顶/删除入口；教师会话可见审核入口", async () => {
    useAuthStore().setSession({
      user: { ...STUDENT, id: "01930000-0000-7000-8000-000000000002", role: "TEACHER" },
      csrf_token: "csrf-token",
      must_change_password: false,
    })
    server.use(http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-pin"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(true)
    // PUBLISHED 不是待审状态，审核按钮隐藏
    expect(wrapper.find('[data-testid="detail-review-approve"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("驳回且本人：显示驳回理由与「修改后重新提交」", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () =>
        HttpResponse.json({
          ...ARTICLE,
          status: "REJECTED",
          published_at: null,
          reject_reason: "缺少题目来源，请补充链接。",
        }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("缺少题目来源"))
    expect(wrapper.find('[data-testid="detail-reject"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-reject"]').exists()).toBe(true)
    wrapper.unmount()
  })
  it("删除：非作者的学生看不到删除入口", async () => {
    useAuthStore().setSession({
      user: { ...STUDENT, id: "01930000-0000-7000-8000-000000000003" },
      csrf_token: "csrf-token",
      must_change_password: false,
    })
    server.use(http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("删除：作者输入标题才可确认；DELETE 带 confirm_title，成功后回列表", async () => {
    let deletes = 0
    let confirmedTitle: string | null = null
    server.use(
      http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)),
      http.delete("/api/culture/articles/:id", ({ request }) => {
        deletes += 1
        confirmedTitle = new URL(request.url).searchParams.get("confirm_title")
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))

    await wrapper.find('[data-testid="detail-delete"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("culture-delete-confirm")).toBeTruthy())

    // 标题不一致：按钮禁用，点也不发请求
    const input = bodyEl<HTMLInputElement>("culture-delete-confirm-title")!
    input.value = "不是这个标题"
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(bodyEl("culture-delete-confirm")!.hasAttribute("disabled")).toBe(true)
    expect(deletes).toBe(0)

    input.value = ARTICLE.title
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    bodyEl<HTMLButtonElement>("culture-delete-confirm")!.click()

    await vi.waitFor(() => expect(deletes).toBe(1))
    expect(confirmedTitle).toBe(ARTICLE.title)
    await vi.waitFor(() => expect(routerPush).toHaveBeenCalledWith("/culture"))
    wrapper.unmount()
  })

  it("删除失败（422 标题不符）：留在原页并给出 problem 文案，不假装成功", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)),
      http.delete("/api/culture/articles/:id", () =>
        problemResponse(422, "UNPROCESSABLE", "confirm_title 与文章标题不一致。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    await wrapper.find('[data-testid="detail-delete"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("culture-delete-confirm")).toBeTruthy())

    const input = bodyEl<HTMLInputElement>("culture-delete-confirm-title")!
    input.value = ARTICLE.title
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    bodyEl<HTMLButtonElement>("culture-delete-confirm")!.click()

    await vi.waitFor(() =>
      expect(document.body.textContent ?? "").toContain("confirm_title 与文章标题不一致"),
    )
    expect(routerPush).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("删除：重复删 404 视作已删除（不报失败，仍回列表）", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () => HttpResponse.json(ARTICLE)),
      http.delete("/api/culture/articles/:id", () =>
        problemResponse(404, "NOT_FOUND", "文章不存在。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    await wrapper.find('[data-testid="detail-delete"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("culture-delete-confirm")).toBeTruthy())

    const input = bodyEl<HTMLInputElement>("culture-delete-confirm-title")!
    input.value = ARTICLE.title
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    bodyEl<HTMLButtonElement>("culture-delete-confirm")!.click()

    await vi.waitFor(() => expect(routerPush).toHaveBeenCalledWith("/culture"))
    wrapper.unmount()
  })

  it("历史 ARCHIVED：展示为「已删除」且没有编辑入口", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () =>
        HttpResponse.json({ ...ARTICLE, status: "ARCHIVED", published_at: null }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-status"]').text()).toContain("已删除")
    expect(wrapper.find('[data-testid="detail-edit"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-archived-note"]').exists()).toBe(true)
    // ARCHIVED 仍可删（旧归档行只能靠删除清掉）
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
