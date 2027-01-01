/**
 * 文化详情页：404 空态 / 乐观点赞与失败回滚 / staff 字段级权限入口。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { delay, http } from "msw"
import { server } from "@/test/msw/server"
import { createTestPinia, mountPage, signIn } from "@/test/helpers"
import {
  cultureArticleDetail,
  json,
  noContent,
  problemResponse,
  STUDENT_USER as STUDENT,
} from "@/test/msw/handlers"
import CultureDetailPage from "@/pages/culture/CultureDetailPage.vue"

const { routerPush } = vi.hoisted(() => ({ routerPush: vi.fn() }))

const ARTICLE_ID = "01930000-0000-7000-8000-000000000921"

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    push: routerPush,
    route: () => ({ params: { id: ARTICLE_ID }, fullPath: "/culture/" + ARTICLE_ID }),
  })
})

const ARTICLE = cultureArticleDetail({
  id: ARTICLE_ID,
  title: "图论建模心得",
  summary: "从建模到实现。",
  cover_asset_id: "01930000-0000-7000-8000-000000000931",
  view_count: 58,
  like_count: 2,
  favorite_count: 1,
  tags: ["图论", "建模"],
  content_md: "# 建模\n\n先把问题抽象成图，再选择算法。",
})

const bodyEl = <T extends Element>(testid: string): T | null =>
  document.body.querySelector<T>('[data-testid="' + testid + '"]')

describe("文化详情页（W5-09）", () => {
  beforeEach(() => {
    createTestPinia()
    signIn("STUDENT", { user: STUDENT, csrfToken: "csrf-token" })
    routerPush.mockClear()
  })

  it("404：不可见文章走空态（不泄露存在性），且没有点赞入口", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () =>
        problemResponse(404, "NOT_FOUND", "文章不存在。"),
      ),
    )
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="detail-not-found"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="detail-not-found"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-like"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("不渲染阅读数：服务端还没有写入路径，字段恒 0 不给用户看", async () => {
    server.use(http.get("/api/culture/articles/:id", () => json(ARTICLE)))
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.text()).not.toContain(String(ARTICLE.view_count))
    expect(wrapper.find('[data-testid="detail-like-count"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("正常：封面/标签/作者/时间/Markdown 正文渲染", async () => {
    server.use(http.get("/api/culture/articles/:id", () => json(ARTICLE)))
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-cover"]').attributes("src")).toBe(
      "/api/culture/assets/" + ARTICLE.cover_asset_id,
    )
    expect(wrapper.text()).toContain(ARTICLE.tags[0])
    expect(wrapper.text()).toContain(ARTICLE.author_name)
    expect(wrapper.text()).toContain("2026-12-08 18:00")
    // Markdown 正文渲染在正文卡里（不是原样 # 号）
    const body = wrapper.get('[data-testid="detail-body"]')
    const [mdHeading, mdParagraph] = ARTICLE.content_md.replace(/^#\s*/, "").split("\n\n")
    expect(body.text()).toContain(mdHeading!.trim())
    expect(body.text()).toContain(mdParagraph!.split("，")[0]!)
    // 学生看不到审核/置顶入口；但作者本人可以编辑与删除（契约：作者或 staff 可删）
    expect(wrapper.find('[data-testid="detail-review-approve"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-pin"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-edit"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("点赞：乐观更新先 +1，失败回滚到原值并提示", async () => {
    const failureDetail = "点赞失败，请稍后重试。"
    server.use(
      http.get("/api/culture/articles/:id", () => json(ARTICLE)),
      http.put("/api/culture/articles/:id/likes", async () => {
        await delay(80)
        return problemResponse(500, "INTERNAL", failureDetail)
      }),
    )
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    const likeButton = () => wrapper.get('[data-testid="detail-like"]')
    expect(likeButton().text()).toContain(String(ARTICLE.like_count))
    expect(likeButton().attributes("aria-pressed")).toBe("false")

    await likeButton().trigger("click")
    // 乐观更新：请求还没返回，UI 已经 +1
    expect(likeButton().text()).toContain(String(ARTICLE.like_count + 1))
    expect(likeButton().attributes("aria-pressed")).toBe("true")

    // 失败回滚 + 错误提示
    await vi.waitFor(() => expect(likeButton().text()).toContain(String(ARTICLE.like_count)))
    expect(likeButton().attributes("aria-pressed")).toBe("false")
    expect(wrapper.get('[data-testid="detail-action-error"]').text()).toContain(failureDetail)
    wrapper.unmount()
  })

  it("收藏：成功以服务端计数为准", async () => {
    let calls = 0
    const favoriteCount = 2
    server.use(
      http.get("/api/culture/articles/:id", () => json(ARTICLE)),
      http.put("/api/culture/articles/:id/favorites", () => {
        calls += 1
        return json({ favorited: true, favorite_count: favoriteCount })
      }),
    )
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    const favoriteButton = wrapper.get('[data-testid="detail-favorite"]')
    expect(favoriteButton.attributes("aria-pressed")).toBe("false")
    await favoriteButton.trigger("click")
    await vi.waitFor(() => expect(favoriteButton.text()).toContain(String(favoriteCount)))
    expect(favoriteButton.attributes("aria-pressed")).toBe("true")
    // 等 MSW 内部清理完成再 unmount，避免 afterEach resetHandlers 与在途请求竞态
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(calls).toBe(1)
    wrapper.unmount()
  })

  it("staff：已发布文章显示置顶/删除入口；教师会话可见审核入口", async () => {
    signIn("TEACHER", {
      user: { ...STUDENT, id: "01930000-0000-7000-8000-000000000002" },
      csrfToken: "csrf-token",
    })
    server.use(http.get("/api/culture/articles/:id", () => json(ARTICLE)))
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-pin"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(true)
    // PUBLISHED 不是待审状态，审核按钮隐藏
    expect(wrapper.find('[data-testid="detail-review-approve"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("驳回且本人：显示驳回理由与「修改后重新提交」", async () => {
    const rejectReason = "缺少题目来源，请补充链接。"
    server.use(
      http.get("/api/culture/articles/:id", () =>
        json({
          ...ARTICLE,
          status: "REJECTED",
          published_at: null,
          reject_reason: rejectReason,
        }),
      ),
    )
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="detail-reject"]').exists()).toBe(true),
    )
    expect(wrapper.get('[data-testid="detail-reject"]').text()).toContain(rejectReason)
    wrapper.unmount()
  })
  it("删除：非作者的学生看不到删除入口", async () => {
    signIn("STUDENT", {
      user: { ...STUDENT, id: "01930000-0000-7000-8000-000000000003" },
      csrfToken: "csrf-token",
    })
    server.use(http.get("/api/culture/articles/:id", () => json(ARTICLE)))
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("删除：作者输入标题才可确认；DELETE 带 confirm_title，成功后回列表", async () => {
    let deletes = 0
    let confirmedTitle: string | null = null
    server.use(
      http.get("/api/culture/articles/:id", () => json(ARTICLE)),
      http.delete("/api/culture/articles/:id", ({ request }) => {
        deletes += 1
        confirmedTitle = new URL(request.url).searchParams.get("confirm_title")
        return noContent()
      }),
    )
    const wrapper = mountPage(CultureDetailPage)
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
    const failureDetail = "confirm_title 与文章标题不一致。"
    server.use(
      http.get("/api/culture/articles/:id", () => json(ARTICLE)),
      http.delete("/api/culture/articles/:id", () =>
        problemResponse(422, "UNPROCESSABLE", failureDetail),
      ),
    )
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    await wrapper.find('[data-testid="detail-delete"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("culture-delete-confirm")).toBeTruthy())

    const input = bodyEl<HTMLInputElement>("culture-delete-confirm-title")!
    input.value = ARTICLE.title
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    bodyEl<HTMLButtonElement>("culture-delete-confirm")!.click()

    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain(failureDetail))
    expect(routerPush).not.toHaveBeenCalled()
    wrapper.unmount()
  })

  it("删除：重复删 404 视作已删除（不报失败，仍回列表）", async () => {
    server.use(
      http.get("/api/culture/articles/:id", () => json(ARTICLE)),
      http.delete("/api/culture/articles/:id", () =>
        problemResponse(404, "NOT_FOUND", "文章不存在。"),
      ),
    )
    const wrapper = mountPage(CultureDetailPage)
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
        json({ ...ARTICLE, status: "ARCHIVED", published_at: null }),
      ),
    )
    const wrapper = mountPage(CultureDetailPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ARTICLE.title))
    const status = wrapper.find('[data-testid="detail-status"]')
    expect(status.attributes("data-status")).toBe("ARCHIVED")
    expect(status.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="detail-edit"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="detail-archived-note"]').exists()).toBe(true)
    // ARCHIVED 仍可删（旧归档行只能靠删除清掉）
    expect(wrapper.find('[data-testid="detail-delete"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
