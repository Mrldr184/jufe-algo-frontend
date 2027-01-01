/**
 * 公告编辑器（前端校验 / 422 映射到字段 / 201 成功跳详情 / 编辑回填 / 非 staff 无权限）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { SESSION_PAYLOAD, problemResponse, json } from "@/test/msw/handlers"
import BulletinEditorPage from "@/pages/content/bulletins/BulletinEditorPage.vue"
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
      currentRoute: { value: { name: "BulletinEditor" } },
    }),
    useRoute: () => ({ params: routeParams, query: {} }),
    RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
  }
})

const mountPage = () =>
  mount(BulletinEditorPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { template: '<a :href="to"><slot /></a>', props: ["to"] },
      },
    },
  })

const seed = (role: "STUDENT" | "ASSISTANT" = "ASSISTANT"): void => {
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

const fill = async (wrapper: ReturnType<typeof mountPage>, title: string, body: string) => {
  await wrapper.find('[data-testid="bulletin-title"]').setValue(title)
  await wrapper.find("textarea").setValue(body)
}

describe("公告编辑器（W5-10）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    push.mockClear()
    routeParams = {}
  })

  it("校验：标题/正文为空时不发请求，字段下给中文错误", async () => {
    let posts = 0
    server.use(
      http.post("/api/bulletins", () => {
        posts += 1
        return json(BULLETIN_ROW, { status: 201 })
      }),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await wrapper.find('[data-testid="bulletin-save"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="title-error"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="title-error"]').text().trim().length).toBeGreaterThan(0)
    expect(wrapper.get('[data-testid="content-error"]').text().trim().length).toBeGreaterThan(0)
    expect(posts).toBe(0)
    await settle()
    wrapper.unmount()
  })

  it("422：后端校验失败映射到正文字段错误（不发 Toast、不跳转）", async () => {
    const invalidDetail = "正文不能为空（content_md 必填）。"
    server.use(
      http.post("/api/bulletins", () => problemResponse(422, "UNPROCESSABLE", invalidDetail)),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    await fill(wrapper, BULLETIN_ROW.title, "# 正文")
    await wrapper.find('[data-testid="bulletin-save"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="content-error"]').text()).toContain(invalidDetail),
    )
    expect(push).not.toHaveBeenCalled()
    await settle()
    wrapper.unmount()
  })

  it("成功：201 后提交 trim 过的标题/正文与置顶，跳转公告详情", async () => {
    let posted: Record<string, unknown> | null = null
    server.use(
      http.post("/api/bulletins", async ({ request }) => {
        posted = (await request.json()) as Record<string, unknown>
        return json({ ...BULLETIN_ROW, content_md: "# 正文" }, { status: 201 })
      }),
    )
    seed("ASSISTANT")
    const wrapper = mountPage()
    const title = BULLETIN_ROW.title
    const body = "# 正文"
    await fill(wrapper, "  " + title + "  ", "  " + body + "  ")
    await wrapper.find('[data-testid="bulletin-pinned"]').setValue(true)
    await wrapper.find('[data-testid="bulletin-save"]').trigger("click")
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/bulletins/" + BULLETIN_ROW.id))
    expect(posted).toEqual({
      title,
      content_md: body,
      is_pinned: true,
    })
    await settle()
    wrapper.unmount()
  })

  it("编辑模式：GET 回填标题与 Markdown 正文", async () => {
    routeParams = { id: BULLETIN_ROW.id }
    server.use(http.get("/api/bulletins/:id", () => json(BULLETIN_DETAIL_XSS)))
    seed("ASSISTANT")
    const wrapper = mountPage()
    const heading = BULLETIN_DETAIL_XSS.content_md.match(/^#\s+(.*)$/m)![1]!
    await vi.waitFor(() => {
      const input = wrapper.find('[data-testid="bulletin-title"]')
      expect((input.element as HTMLInputElement).value).toBe(BULLETIN_DETAIL_XSS.title)
    })
    const textarea = wrapper.find("textarea")
    expect((textarea.element as HTMLTextAreaElement).value).toContain(heading)
    await settle()
    wrapper.unmount()
  })

  it("非 staff：直接走无权限五态，不发请求", async () => {
    seed("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="bulletin-save"]').exists()).toBe(false)
    await settle()
    wrapper.unmount()
  })
})
