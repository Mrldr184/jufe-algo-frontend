/**
 * 公告详情（XSS 清洗 / 404 空态 / staff 删除后回列表）。
 *
 * XSS 用例直接断言渲染后的 DOM：<script>、onerror、javascript: 都不能出现在 innerHTML 里
 * （内容一律走 shared/ui/markdown/MarkdownView，页面不自己写 v-html）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { SESSION_PAYLOAD, problemResponse, json, noContent } from "@/test/msw/handlers"
import BulletinDetailPage from "@/pages/content/bulletins/BulletinDetailPage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { BULLETIN_DETAIL_XSS, BULLETIN_ROW } from "../testing/bulletinFixtures"

const push = vi.fn()
let routeParams: Record<string, string> = {}

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push,
      replace: vi.fn(),
      currentRoute: { value: { name: "BulletinDetail" } },
    }),
    useRoute: () => ({ params: routeParams, query: {} }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountPage = () =>
  mount(BulletinDetailPage, {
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

describe("公告详情（W5-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    push.mockClear()
    routeParams = { id: BULLETIN_ROW.id }
  })

  it("XSS：script / onerror / javascript: 被清洗，正常 Markdown 仍然渲染", async () => {
    seed("STUDENT")
    server.use(http.get("/api/bulletins/:id", () => json(BULLETIN_DETAIL_XSS)))
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="markdown-body"]').exists()).toBe(true),
    )

    const body = wrapper.find('[data-testid="markdown-body"]')
    const boldText = BULLETIN_DETAIL_XSS.content_md.match(/\*\*(.+?)\*\*/)![1]!
    const plainText = BULLETIN_DETAIL_XSS.content_md
      .split("\n")
      .at(-1)!
      .replace(/\*\*/g, "")
      .split(" ")
      .at(-1)!
    const html = (body.element as HTMLElement).innerHTML
    expect(html).not.toContain("<script")
    expect(html).not.toContain("onerror")
    expect(html).not.toContain("javascript:")
    // 正常 Markdown 仍在（标题 / 加粗 / 正文）
    expect(body.text()).toContain(boldText)
    expect(body.text()).toContain(plainText)
    // 页面不渲染任何 script 元素
    expect(document.querySelectorAll("script").length).toBe(0)
    await settle()
    wrapper.unmount()
  })

  it("404：公告不存在 → 空态文案 + 返回列表入口", async () => {
    seed("STUDENT")
    server.use(
      http.get("/api/bulletins/:id", () =>
        problemResponse(404, "NOT_FOUND", "公告不存在或已被删除。"),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="bulletin-back-empty"]').exists()).toBe(true)
    await wrapper.find('[data-testid="bulletin-back-empty"]').trigger("click")
    expect(push).toHaveBeenCalledWith("/bulletins")
    await settle()
    wrapper.unmount()
  })

  it("staff 删除：确认后 DELETE 成功，回公告列表并提示", async () => {
    const deleted: string[] = []
    seed("ASSISTANT")
    server.use(
      http.get("/api/bulletins/:id", () => json(BULLETIN_DETAIL_XSS)),
      http.delete("/api/bulletins/:id", ({ params }) => {
        deleted.push(String(params.id))
        return noContent()
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="bulletin-delete"]').length).toBe(1),
    )
    await wrapper.find('[data-testid="bulletin-delete"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    expect(document.querySelector('[data-testid="confirm-message"]')?.textContent).toContain(
      BULLETIN_DETAIL_XSS.title,
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deleted).toContain(BULLETIN_ROW.id))
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/bulletins"))
    await settle()
    wrapper.unmount()
  })
})
