/**
 * /me/oj 绑定/换绑与同步详情：错误留在弹窗、换号二次确认、同号刷新、同步摘要只读 overview。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import MeOjPage from "@/pages/me/oj/MeOjPage.vue"
import { ojOverview, problemResponse, json } from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { configureClient } from "@/shared/api/client"

const CSRF = "b".repeat(64)

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const mountPage = () =>
  mount(MeOjPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const seed = (): void => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000101",
      username: "s20230001",
      name: "张三",
      role: "STUDENT",
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: CSRF,
    must_change_password: false,
  })
}

const ACCOUNT_ID = "01930000-0000-7000-8000-000000000501"
const boundSync = {
  status: "SUCCEEDED",
  last_success_at: "2026-12-08T02:00:00Z",
  last_attempt_at: "2026-12-08T02:00:00Z",
  last_finished_at: "2026-12-08T02:00:10Z",
  pending_full_sync: false,
  needs_rebind: false,
  interrupted: false,
}

const boundOverview = (username: string) =>
  ojOverview({
    CODEFORCES: {
      bound: true,
      binding_state: "BOUND",
      account: { id: ACCOUNT_ID, username, bound_at: "2026-12-01T02:00:00Z" },
      sync: boundSync,
      submission_count: 9,
      actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
    },
  })

const settle = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

const inputValue = (selector: string): HTMLInputElement =>
  document.querySelector(selector) as HTMLInputElement

const expectBoundSummary = (
  wrapper: ReturnType<typeof mountPage>,
  bound: number,
  total: number,
): void => {
  const summary = wrapper.get('[data-testid="oj-binding-summary"]')
  expect(summary.attributes("data-bound")).toBe(String(bound))
  expect(summary.attributes("data-total")).toBe(String(total))
}

describe("/me/oj 绑定与换绑（统一动作）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
    configureClient({ getCsrfToken: () => CSRF, onUnauthenticated: () => {} })
  })

  it("绑定成功：POST 带平台/用户名/CSRF，刷新后行显示新用户名与计数 +1", async () => {
    seed()
    let created = false
    let body: Record<string, unknown> | null = null
    let csrf = ""
    server.use(
      http.get("/api/oj/sync-overview", () =>
        json(created ? boundOverview("new_handle") : ojOverview()),
      ),
      http.post("/api/oj-accounts", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        csrf = request.headers.get("x-csrf-token") ?? ""
        created = true
        return json({}, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="oj-bind"]').length).toBeGreaterThan(0),
    )
    expectBoundSummary(wrapper, 0, 6)
    await wrapper.findAll('[data-testid="oj-bind"]')[0]!.trigger("click")
    await vi.waitFor(() => expect(inputValue('[data-testid="oj-username"]')).toBeTruthy())
    const input = inputValue('[data-testid="oj-username"]')
    input.value = "new_handle"
    input.dispatchEvent(new Event("input"))
    await settle()
    inputValue('[data-testid="oj-submit"]').click()
    await vi.waitFor(() => expect(wrapper.text()).toContain("new_handle"))
    expect(body).toEqual({ platform: "CODEFORCES", username: "new_handle" })
    expect(csrf).toBe(CSRF)
    expectBoundSummary(wrapper, 1, 6)
    wrapper.unmount()
  })

  it("总览返回空列表时显示空态，不渲染空白卡片", async () => {
    seed()
    server.use(
      http.get("/api/oj/sync-overview", () =>
        json({
          items: [],
          bound_count: 0,
          total_count: 0,
          generated_at: "2026-12-09T02:00:00Z",
        }),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true))
    expectBoundSummary(wrapper, 0, 0)
    expect(wrapper.findAll('[data-testid="oj-row"]')).toHaveLength(0)
    wrapper.unmount()
  })

  it("校验空用户名不发请求；409 冲突在弹窗内显示 problem.detail 且不关闭", async () => {
    seed()
    let posts = 0
    const conflictDetail = "该用户名已被其他账号绑定。"
    server.use(
      http.get("/api/oj/sync-overview", () => json(ojOverview())),
      http.post("/api/oj-accounts", () => {
        posts += 1
        return problemResponse(409, "ALREADY_EXISTS", conflictDetail)
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="oj-bind"]').exists()).toBe(true))
    await wrapper.find('[data-testid="oj-bind"]').trigger("click")
    await vi.waitFor(() => expect(inputValue('[data-testid="oj-submit"]')).toBeTruthy())
    inputValue('[data-testid="oj-submit"]').click()
    await vi.waitFor(() =>
      expect(
        document.querySelector('[data-testid="oj-field-error"]')?.textContent?.trim().length,
      ).toBeGreaterThan(0),
    )
    expect(posts).toBe(0)

    const input = inputValue('[data-testid="oj-username"]')
    input.value = "taken"
    input.dispatchEvent(new Event("input"))
    await settle()
    inputValue('[data-testid="oj-submit"]').click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="error-state"]')?.textContent).toContain(
        conflictDetail,
      ),
    )
    expect(posts).toBe(1)
    expect(document.querySelector('[data-testid="oj-submit"]')).toBeTruthy()
    wrapper.unmount()
  })

  it("换绑到另一个账号：先确认（取消不发 PATCH），确认后 PATCH 同号绑定 id", async () => {
    seed()
    const patched: string[] = []
    let username = "tourist"
    server.use(
      http.get("/api/oj/sync-overview", () => json(boundOverview(username))),
      http.patch("/api/oj-accounts/:id", async ({ request, params }) => {
        const body = (await request.json()) as { username?: string }
        patched.push(String(params.id) + "|" + String(body.username))
        username = String(body.username)
        return json({})
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("tourist"))
    await wrapper.find('[data-testid="oj-rebind"]').trigger("click")
    await vi.waitFor(() => expect(inputValue('[data-testid="oj-username"]').value).toBe("tourist"))
    const input = inputValue('[data-testid="oj-username"]')
    input.value = "someone_else"
    input.dispatchEvent(new Event("input"))
    await settle()
    inputValue('[data-testid="oj-submit"]').click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    const confirmLines = (
      document.querySelector('[data-testid="confirm-message"]')?.textContent ?? ""
    ).split("\n")
    expect(confirmLines).toHaveLength(2)
    expect(confirmLines[0]).toContain("CodeForces")
    expect(confirmLines[1]).toContain("tourist")
    expect(confirmLines[1]).toContain("someone_else")
    expect(patched).toEqual([])
    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await settle()
    expect(document.querySelector('[data-testid="confirm-ok"]')).toBeNull()
    expect(patched).toEqual([])

    inputValue('[data-testid="oj-submit"]').click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(patched).toEqual([ACCOUNT_ID + "|someone_else"]))
    await vi.waitFor(() => expect(wrapper.text()).toContain("someone_else"))
    expect(document.querySelector('[data-testid="confirm-ok"]')).toBeNull()
    wrapper.unmount()
  })

  it("换绑同一 handle 是刷新：不弹换号确认，直接 PATCH", async () => {
    seed()
    let patches = 0
    server.use(
      http.get("/api/oj/sync-overview", () => json(boundOverview("tourist"))),
      http.patch("/api/oj-accounts/:id", () => {
        patches += 1
        return json({})
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="oj-rebind"]').exists()).toBe(true))
    await wrapper.find('[data-testid="oj-rebind"]').trigger("click")
    await vi.waitFor(() => expect(inputValue('[data-testid="oj-username"]').value).toBe("tourist"))
    inputValue('[data-testid="oj-submit"]').click()
    await vi.waitFor(() => expect(patches).toBe(1))
    expect(document.querySelector('[data-testid="confirm-ok"]')).toBeNull()
    wrapper.unmount()
  })

  it("同步详情直接展示总览里的失败摘要与错误码，刷新走 overview", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/oj/sync-overview", () => {
        calls += 1
        return json(
          ojOverview({
            CODEFORCES: {
              bound: true,
              binding_state: "BOUND",
              account: { id: ACCOUNT_ID, username: "tourist", bound_at: "2026-12-01T02:00:00Z" },
              sync: {
                ...boundSync,
                status: "FAILED",
                last_success_at: "2026-12-07T02:00:00Z",
                last_finished_at: "2026-12-08T02:00:10Z",
              },
              failure_code: "FETCH_RATE_LIMITED",
              failure_message: "平台限流",
              actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
            },
          }),
        )
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="oj-sync-state"]').exists()).toBe(true),
    )
    await wrapper.find('[data-testid="oj-sync-state"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="sync-detail-dialog"]')).toBeTruthy(),
    )
    const dialog = document.querySelector('[data-testid="sync-detail-dialog"]') as HTMLElement
    expect(
      dialog.querySelector('[data-testid="sync-detail-status"]')?.textContent?.trim().length,
    ).toBeGreaterThan(0)
    expect(
      dialog.querySelector('[data-testid="sync-error"]')?.textContent?.trim().length,
    ).toBeGreaterThan(0)
    expect(dialog.querySelector('[data-testid="sync-detail-code"]')?.textContent).toContain(
      "FETCH_RATE_LIMITED",
    )
    expect(dialog.textContent).toContain("12-07 10:00")
    const before = calls
    ;(document.querySelector('[data-testid="sync-detail-refresh"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(calls).toBe(before + 1))
    wrapper.unmount()
  })
})
