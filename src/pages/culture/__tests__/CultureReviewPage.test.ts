/**
 * 文化审核台（W5-09）：驳回理由必填 / 通过即发布并从队列移除 / 403 无权限。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import CultureReviewPage from "@/pages/culture/CultureReviewPage.vue"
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

const ARTICLE_ID = "01930000-0000-7000-8000-000000000951"
const TEACHER = {
  id: "01930000-0000-7000-8000-000000000002",
  username: "t20230001",
  name: "李老师",
  role: "TEACHER",
  student_id: null,
  avatar_url: "",
}
const PENDING = {
  id: ARTICLE_ID,
  category: "NOTE",
  status: "PENDING",
  title: "待审的题解",
  summary: "先提交再审核。",
  cover_asset_id: null,
  author_id: "01930000-0000-7000-8000-000000000001",
  author_name: "张三",
  pinned: false,
  published_at: null,
  reject_reason: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: ["题解"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
}

const pageOf = (items: unknown[]) => ({
  items,
  self: "/api/culture/articles?limit=20&status=PENDING",
  first: "/api/culture/articles?limit=20&status=PENDING",
  prev: null,
  next: null,
  last: "/api/culture/articles?limit=20&status=PENDING",
})

const mountPage = (props: Record<string, unknown> = {}) =>
  mount(CultureReviewPage, {
    props,
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: "<a><slot /></a>" },
      },
    },
  })

const bodyEl = <T extends Element>(testid: string): T | null =>
  document.body.querySelector<T>('[data-testid="' + testid + '"]')

const setDialogReason = async (value: string): Promise<void> => {
  const textarea = bodyEl<HTMLTextAreaElement>("review-dialog-reason")
  expect(textarea).toBeTruthy()
  textarea!.value = value
  textarea!.dispatchEvent(new Event("input", { bubbles: true }))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe("文化审核台（W5-09）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerPush.mockClear()
    useAuthStore().setSession({
      user: TEACHER,
      csrf_token: "csrf-token",
      must_change_password: false,
    })
  })

  it("查询：只拉 status=PENDING", async () => {
    const queries: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        queries.push(new URL(request.url).searchParams.get("status"))
        return HttpResponse.json(pageOf([PENDING]))
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(PENDING.title))
    expect(queries).toEqual(["PENDING"])
    wrapper.unmount()
  })

  it("驳回：理由为空时前端拦下；填写后 PATCH 带 reject_reason 并移除条目", async () => {
    let patches = 0
    let patchBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/culture/articles", () => HttpResponse.json(pageOf([PENDING]))),
      http.patch("/api/culture/articles/:id", async ({ request }) => {
        patches += 1
        patchBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...PENDING, status: "REJECTED", reject_reason: "请补充来源。" })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(PENDING.title))

    await wrapper.find('[data-testid="review-reject-' + ARTICLE_ID + '"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("review-dialog-submit")).toBeTruthy())

    // 空理由：前端拦下，不发 PATCH
    bodyEl<HTMLButtonElement>("review-dialog-submit")!.click()
    await vi.waitFor(() => expect(bodyEl("review-dialog-error")).toBeTruthy())
    expect(bodyEl("review-dialog-error")!.textContent).toContain("请填写驳回理由")
    expect(patches).toBe(0)

    // 填写理由后提交
    await setDialogReason("请补充题目来源。")
    bodyEl<HTMLButtonElement>("review-dialog-submit")!.click()
    await vi.waitFor(() => expect(patches).toBe(1))
    expect(patchBody).toMatchObject({
      status: "REJECTED",
      reject_reason: "请补充题目来源。",
    })
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="review-notice"]').text()).toContain("已驳回"),
    )
    expect(wrapper.findAll('[data-testid="review-row"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("通过：PATCH status=PUBLISHED，提示并移除队列项", async () => {
    let patchBody: Record<string, unknown> | null = null
    server.use(
      http.get("/api/culture/articles", () => HttpResponse.json(pageOf([PENDING]))),
      http.patch("/api/culture/articles/:id", async ({ request }) => {
        patchBody = (await request.json()) as Record<string, unknown>
        return HttpResponse.json({ ...PENDING, status: "PUBLISHED" })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(PENDING.title))
    await wrapper.find('[data-testid="review-approve-' + ARTICLE_ID + '"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("review-dialog-submit")).toBeTruthy())
    bodyEl<HTMLButtonElement>("review-dialog-submit")!.click()
    await vi.waitFor(() => expect(patchBody).toEqual({ status: "PUBLISHED" }))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="review-notice"]').text()).toContain("已通过"),
    )
    expect(wrapper.findAll('[data-testid="review-row"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("403：非 staff 返回无权限五态", async () => {
    server.use(
      http.get("/api/culture/articles", () =>
        problemResponse(403, "PERMISSION_DENIED", "学生不能查看待审文章。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="no-permission"]')).toBeTruthy(),
    )
    expect(wrapper.find('[data-testid="review-list"]').exists()).toBe(false)
    wrapper.unmount()
  })
  it("后台模式：状态 Tab 切换会带对应 status 查询", async () => {
    const statuses: Array<string | null> = []
    server.use(
      http.get("/api/culture/articles", ({ request }) => {
        const status = new URL(request.url).searchParams.get("status")
        statuses.push(status)
        return HttpResponse.json(
          status === "PUBLISHED"
            ? pageOf([{ ...PENDING, status: "PUBLISHED" }])
            : pageOf([PENDING]),
        )
      }),
    )
    const wrapper = mountPage({ adminMode: true })
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="review-tab-published"]').exists()).toBe(true),
    )
    await vi.waitFor(() => expect(statuses).toEqual(["PENDING"]))
    await wrapper.find('[data-testid="review-tab-published"]').trigger("click")
    await vi.waitFor(() => expect(statuses).toContain("PUBLISHED"))
    wrapper.unmount()
  })

  it("后台模式：已发布文章也能删（DELETE 带 confirm_title，成功后移除条目）", async () => {
    const published = { ...PENDING, status: "PUBLISHED", published_at: "2026-12-08T10:00:00Z" }
    let confirmedTitle: string | null = null
    server.use(
      http.get("/api/culture/articles", () => HttpResponse.json(pageOf([published]))),
      http.delete("/api/culture/articles/:id", ({ request }) => {
        confirmedTitle = new URL(request.url).searchParams.get("confirm_title")
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage({ adminMode: true })
    await vi.waitFor(() => expect(wrapper.text()).toContain(published.title))

    await wrapper.find('[data-testid="review-delete-' + ARTICLE_ID + '"]').trigger("click")
    await vi.waitFor(() => expect(bodyEl("culture-delete-confirm")).toBeTruthy())
    const input = bodyEl<HTMLInputElement>("culture-delete-confirm-title")!
    input.value = published.title
    input.dispatchEvent(new Event("input", { bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 0))
    bodyEl<HTMLButtonElement>("culture-delete-confirm")!.click()

    await vi.waitFor(() => expect(confirmedTitle).toBe(published.title))
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="review-row"]')).toHaveLength(0))
    wrapper.unmount()
  })
})
