/**
 * 页面级 MSW 流程：绑定成功后总览刷新显示新用户名；解绑走按平台命令并回到未绑定。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import MeOjPage from "@/pages/me/oj/MeOjPage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { ojOverview, SESSION_PAYLOAD, json, noContent } from "@/test/msw/handlers"

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
    useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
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

const seedStudent = (): void => {
  const auth = useAuthStore()
  auth.setSession({
    user: { ...SESSION_PAYLOAD.user, id: "01930000-0000-7000-8000-000000000101" },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const boundItem = (overrides: Record<string, unknown> = {}) => ({
  bound: true,
  binding_state: "BOUND",
  account: {
    id: "01930000-0000-7000-8000-000000000501",
    username: "tourist",
    bound_at: "2026-12-01T02:00:00Z",
  },
  sync: {
    status: "SUCCEEDED",
    last_success_at: "2026-12-08T02:00:00Z",
    last_attempt_at: "2026-12-08T02:00:00Z",
    last_finished_at: "2026-12-08T02:00:10Z",
    pending_full_sync: false,
    needs_rebind: false,
    interrupted: false,
  },
  submission_count: 12,
  actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
  ...overrides,
})

const expectBoundSummary = (
  wrapper: ReturnType<typeof mountPage>,
  bound: number,
  total: number,
): void => {
  const summary = wrapper.get('[data-testid="oj-binding-summary"]')
  expect(summary.attributes("data-bound")).toBe(String(bound))
  expect(summary.attributes("data-total")).toBe(String(total))
}

describe("OJ 绑定/解绑流程（页面级 MSW）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("绑定成功：弹窗提交后总览刷新显示新用户名、已绑定计数 +1", async () => {
    seedStudent()
    let bound = false
    let body: Record<string, unknown> | null = null
    server.use(
      http.get("/api/oj/sync-overview", () =>
        json(
          bound
            ? ojOverview({
                CODEFORCES: boundItem({
                  account: { ...boundItem().account, username: "new_handle" },
                }),
              })
            : ojOverview(),
        ),
      ),
      http.post("/api/oj-accounts", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        bound = true
        return json({}, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='oj-bind']").length).toBeGreaterThan(0),
    )
    expectBoundSummary(wrapper, 0, 6)
    await wrapper.findAll("[data-testid='oj-bind']")[0]!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid='oj-username']")).toBeTruthy(),
    )
    const input = document.querySelector("[data-testid='oj-username']") as HTMLInputElement
    input.value = "new_handle"
    input.dispatchEvent(new Event("input"))
    await vi.waitFor(() => expect(document.querySelector("[data-testid='oj-submit']")).toBeTruthy())
    ;(document.querySelector("[data-testid='oj-submit']") as HTMLButtonElement).click()

    await vi.waitFor(() => expect(wrapper.text()).toContain("new_handle"))
    expectBoundSummary(wrapper, 1, 6)
    expect(body).toEqual({ platform: "CODEFORCES", username: "new_handle" })
    wrapper.unmount()
  })

  it("解绑成功：二次确认带 overview 的提交数，按平台 DELETE 后回到「未绑定」且计数归零", async () => {
    seedStudent()
    let bound = true
    const deleted: string[] = []
    server.use(
      http.get("/api/oj/sync-overview", () =>
        json(bound ? ojOverview({ CODEFORCES: boundItem() }) : ojOverview()),
      ),
      http.delete("/api/oj/bindings/:platform", ({ params }) => {
        deleted.push(String(params.platform))
        bound = false
        return noContent()
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("tourist"))
    expectBoundSummary(wrapper, 1, 6)

    await wrapper.find("[data-testid='oj-unbind']").trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid='confirm-ok']")).toBeTruthy(),
    )
    const confirmText = document.querySelector("[data-testid='confirm-message']")?.textContent ?? ""
    expect(confirmText).toContain(String(boundItem().submission_count))
    expect(confirmText).toContain("CodeForces")
    ;(document.querySelector("[data-testid='confirm-ok']") as HTMLButtonElement).dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    )

    await vi.waitFor(() => expect(deleted).toEqual(["CODEFORCES"]))
    await vi.waitFor(() => expect(wrapper.text()).not.toContain("tourist"))
    expectBoundSummary(wrapper, 0, 6)
    const rows = wrapper.findAll("[data-testid='oj-row']")
    expect(rows).toHaveLength(6)
    expect(rows.every((row) => row.attributes("data-bound") === "false")).toBe(true)
    wrapper.unmount()
  })
})
