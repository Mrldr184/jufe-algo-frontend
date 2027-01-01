/**
 * 公告列表（空态 / 置顶与游标加载更多 / 错误态 / staff 删除交互）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { SESSION_PAYLOAD, problemResponse, json, noContent } from "@/test/msw/handlers"
import BulletinListPage from "@/pages/content/bulletins/BulletinListPage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { BULLETIN_ROW, BULLETIN_ROW_OLD, bulletinsPage } from "../testing/bulletinFixtures"

const push = vi.fn()
vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push,
      replace: vi.fn(),
      currentRoute: { value: { name: "BulletinList" } },
    }),
    useRoute: () => ({ params: {}, query: {} }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountPage = () =>
  mount(BulletinListPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
      },
    },
  })

const seed = (role: "STUDENT" | "ASSISTANT" = "STUDENT"): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: { ...SESSION_PAYLOAD.user, role },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 8; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 20))
}

describe("公告列表（W5-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    push.mockClear()
  })

  it("空态：没有任何公告时给 EmptyState 与原因，学生看不到新建入口", async () => {
    seed("STUDENT")
    server.use(http.get("/api/bulletins", () => json(bulletinsPage([], null))))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="bulletin-empty"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="bulletin-new"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="bulletin-empty-new"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })

  it("成功：置顶标记 + 作者快照 + 时间（Asia/Shanghai）+ staff 操作；加载更多带游标追加", async () => {
    const queries: string[] = []
    server.use(
      http.get("/api/bulletins", ({ request }) => {
        const url = new URL(request.url)
        queries.push(url.search)
        const cursor = url.searchParams.get("cursor")
        if (cursor) return json(bulletinsPage([BULLETIN_ROW_OLD], null))
        return json(bulletinsPage([BULLETIN_ROW], "/api/bulletins?limit=20&cursor=page2"))
      }),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain(BULLETIN_ROW.title))
    expect(wrapper.find('[data-testid="bulletin-pinned"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(BULLETIN_ROW.author_name)
    // 2026-12-08T02:00:00Z → 北京时间 10:00（不是浏览器本地时区）
    expect(wrapper.text()).toContain("2026-12-08 10:00")
    expect(wrapper.find('[data-testid="bulletin-new"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="bulletin-edit"]').length).toBe(1)
    expect(wrapper.findAll('[data-testid="bulletin-row"]').length).toBe(1)

    await wrapper.find('[data-testid="bulletin-more"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(BULLETIN_ROW_OLD.title))
    expect(queries.some((query) => query.includes("cursor=page2"))).toBe(true)
    expect(wrapper.findAll('[data-testid="bulletin-row"]').length).toBe(2)
    await settle()
    wrapper.unmount()
  })

  it("错误态：500 → 卡内错误条 + 重试（不弹整页遮罩）", async () => {
    seed("STUDENT")
    const loadFailure = "公告服务暂时不可用"
    server.use(http.get("/api/bulletins", () => problemResponse(500, "INTERNAL", loadFailure)))
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.text()).toContain(loadFailure)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await settle()
    wrapper.unmount()
  })

  it("staff 删除：二次确认后 DELETE，成功回列表刷新", async () => {
    const deleted: string[] = []
    server.use(
      http.get("/api/bulletins", () => json(bulletinsPage([BULLETIN_ROW], null))),
      http.delete("/api/bulletins/:id", ({ params }) => {
        deleted.push(String(params.id))
        return noContent()
      }),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="bulletin-delete"]').length).toBe(1),
    )
    await wrapper.find('[data-testid="bulletin-delete"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="confirm-message"]')?.textContent).toContain(
      BULLETIN_ROW.title,
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deleted).toContain(BULLETIN_ROW.id))
    await settle()
    wrapper.unmount()
  })
})
