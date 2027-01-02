/**
 * /me/oj 统一解绑与授权撤销：服务端账号与纯插件授权共用按平台命令；
 * 撤销走共享详情/确认文案并刷新总览。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import MeOjPage from "@/pages/me/oj/MeOjPage.vue"
import {
  ojOverview,
  pluginAuthorization,
  problemResponse,
  json,
  noContent,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { configureClient } from "@/shared/api/client"
import { REVOKE_AUTH_CONFIRM } from "@/features/oj"

const CSRF = "d".repeat(64)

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
const AUTH_ID = "01930000-0000-7000-8000-0000000006b1"
const readySync = {
  status: "SUCCEEDED",
  last_success_at: "2026-12-08T02:00:00Z",
  last_attempt_at: "2026-12-08T02:00:00Z",
  last_finished_at: "2026-12-08T02:00:10Z",
  pending_full_sync: false,
  needs_rebind: false,
  interrupted: false,
}

const serverBoundOverview = () =>
  ojOverview({
    CODEFORCES: {
      bound: true,
      binding_state: "BOUND",
      account: { id: ACCOUNT_ID, username: "tourist", bound_at: "2026-12-01T02:00:00Z" },
      sync: readySync,
      submission_count: 751,
      actions: ["VIEW_SYNC", "REBIND_ACCOUNT", "UNBIND"],
    },
  })

const pluginOverview = (revoked: boolean) =>
  revoked
    ? ojOverview({
        ATCODER: {
          binding_state: "AUTH_REVOKED",
          authorization: pluginAuthorization("ATCODER", "REVOKED", {
            id: AUTH_ID,
            status: "REVOKED",
            revoked_at: "2026-12-06T02:00:00Z",
          }),
          actions: ["PLUGIN_GUIDE", "MANAGE_AUTHORIZATION", "UNBIND"],
        },
      })
    : ojOverview({
        ATCODER: {
          bound: true,
          binding_state: "BOUND",
          authorization: pluginAuthorization("ATCODER", "ACTIVE", { id: AUTH_ID }),
          sync: readySync,
          submission_count: 0,
          actions: ["VIEW_SYNC", "MANAGE_AUTHORIZATION", "UNBIND"],
        },
      })

const clickConfirm = (): void => {
  ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
}

const expectBoundSummary = (
  wrapper: ReturnType<typeof mountPage>,
  bound: number,
  total: number,
): void => {
  const summary = wrapper.get('[data-testid="oj-binding-summary"]')
  expect(summary.attributes("data-bound")).toBe(String(bound))
  expect(summary.attributes("data-total")).toBe(String(total))
}

const rowOf = (wrapper: ReturnType<typeof mountPage>, platform: string) => {
  const found = wrapper
    .findAll('[data-testid="oj-row"]')
    .find((node) => node.attributes("data-platform") === platform)
  if (!found) throw new Error("missing row " + platform)
  return found
}

describe("/me/oj 解绑与撤销", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
    configureClient({ getCsrfToken: () => CSRF, onUnauthenticated: () => {} })
  })

  it("服务端解绑：确认文案用 overview 的提交数，取消不发请求，确认后 DELETE /api/oj/bindings/{platform}", async () => {
    seed()
    let bound = true
    const deletes: string[] = []
    let csrf = ""
    server.use(
      http.get("/api/oj/sync-overview", () => json(bound ? serverBoundOverview() : ojOverview())),
      http.delete("/api/oj/bindings/:platform", ({ request, params }) => {
        deletes.push(String(params.platform))
        csrf = request.headers.get("x-csrf-token") ?? ""
        bound = false
        return noContent()
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="oj-unbind"]').exists()).toBe(true))
    await wrapper.find('[data-testid="oj-unbind"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    const confirmText = document.querySelector('[data-testid="confirm-message"]')?.textContent ?? ""
    expect(confirmText.split("\n")).toHaveLength(2)
    expect(confirmText).toContain("CodeForces")
    expect(confirmText).toContain("751")
    expect(confirmText).toContain("tourist")
    expect(deletes).toEqual([])
    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(deletes).toEqual([])

    await wrapper.find('[data-testid="oj-unbind"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    clickConfirm()
    await vi.waitFor(() => expect(deletes).toEqual(["CODEFORCES"]))
    expect(csrf).toBe(CSRF)
    await vi.waitFor(() => expectBoundSummary(wrapper, 0, 6))
    const unboundState = rowOf(wrapper, "CODEFORCES").get('[data-testid="oj-binding-state"]')
    expect(unboundState.attributes("data-state")).toBe("UNBOUND")
    expect(unboundState.text().trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("纯插件授权没有账号也能解绑：确认提示授权失效与平台名，走同一 DELETE 命令", async () => {
    seed()
    let bound = true
    const deletes: string[] = []
    server.use(
      http.get("/api/oj/sync-overview", () => json(bound ? pluginOverview(false) : ojOverview())),
      http.delete("/api/oj/bindings/:platform", ({ params }) => {
        deletes.push(String(params.platform))
        bound = false
        return noContent()
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expectBoundSummary(wrapper, 1, 6))
    const atcoder = () => rowOf(wrapper, "ATCODER")
    await atcoder().find('[data-testid="oj-unbind"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    const confirmText = document.querySelector('[data-testid="confirm-message"]')?.textContent ?? ""
    expect(confirmText.split("\n")).toHaveLength(3)
    expect(confirmText).toContain("AtCoder")
    expect(confirmText.trim().length).toBeGreaterThan(0)
    clickConfirm()
    await vi.waitFor(() => expect(deletes).toEqual(["ATCODER"]))
    await vi.waitFor(() => expectBoundSummary(wrapper, 0, 6))
    const unboundState = atcoder().get('[data-testid="oj-binding-state"]')
    expect(unboundState.attributes("data-state")).toBe("UNBOUND")
    expect(unboundState.text().trim().length).toBeGreaterThan(0)
    expect(atcoder().find('[data-testid="oj-bind"]').exists()).toBe(false)
    expect(atcoder().find('[data-testid="oj-plugin-guide"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("撤销授权：共享详情显示 effective_status，二次确认文案共用，确认后 DELETE 并刷新为已撤销", async () => {
    seed()
    let revoked = false
    const deletes: string[] = []
    server.use(
      http.get("/api/oj/sync-overview", () => json(pluginOverview(revoked))),
      http.delete("/api/plugin-authorizations/:id", ({ params }) => {
        deletes.push(String(params.id))
        revoked = true
        return noContent()
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="oj-manage-auth"]').exists()).toBe(true),
    )
    await wrapper.find('[data-testid="oj-manage-auth"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="oj-auth-dialog"]')).toBeTruthy(),
    )
    const dialog = (): HTMLElement =>
      document.querySelector('[data-testid="oj-auth-dialog"]') as HTMLElement
    expect(
      dialog().querySelector('[data-testid="auth-detail-platform"]')?.textContent?.trim(),
    ).toBe("AtCoder")
    const authStatus = dialog().querySelector('[data-testid="auth-detail-status"]')
    expect(authStatus?.getAttribute("data-status")).toBe("ACTIVE")
    expect(authStatus?.textContent?.trim()).toBe("已生效")
    expect(dialog().querySelector('[data-testid="auth-detail-permanent"]')?.textContent).toContain(
      "授权一直有效，直到你撤销或解绑",
    )
    expect(dialog().textContent ?? "").not.toContain("有效期")

    ;(dialog().querySelector('[data-testid="revoke-auth"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    expect(document.body.textContent ?? "").toContain(REVOKE_AUTH_CONFIRM.message)
    expect(deletes).toEqual([])
    ;(document.querySelector('[data-testid="confirm-cancel"]') as HTMLButtonElement).click()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(deletes).toEqual([])

    ;(dialog().querySelector('[data-testid="revoke-auth"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    clickConfirm()
    await vi.waitFor(() => expect(deletes).toEqual([AUTH_ID]))
    const revokedAtCoder = rowOf(wrapper, "ATCODER")
    await vi.waitFor(() =>
      expect(revokedAtCoder.get('[data-testid="oj-binding-state"]').attributes("data-state")).toBe(
        "AUTH_REVOKED",
      ),
    )
    expect(
      revokedAtCoder.get('[data-testid="oj-binding-state"]').text().trim().length,
    ).toBeGreaterThan(0)
    expect(revokedAtCoder.get('[data-testid="oj-authorization"]').text()).toContain("12-06 10:00")
    expect(document.querySelector('[data-testid="oj-auth-dialog"]')).toBeNull()
    expect(revokedAtCoder.find('[data-testid="oj-bind"]').exists()).toBe(false)
    expect(revokedAtCoder.find('[data-testid="oj-manage-auth"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("撤销失败：保留授权弹层并给出错误文案（不关闭、不刷新成成功态）", async () => {
    seed()
    const failureDetail = "不能撤销其他用户的授权。"
    const toasts: string[] = []
    const onToast = (event: Event): void => {
      const detail = (event as CustomEvent<{ message: string }>).detail
      if (detail?.message) toasts.push(detail.message)
    }
    window.addEventListener("show-toast", onToast)
    server.use(
      http.get("/api/oj/sync-overview", () => json(pluginOverview(false))),
      http.delete("/api/plugin-authorizations/:id", () =>
        problemResponse(403, "FORBIDDEN", failureDetail),
      ),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="oj-manage-auth"]').exists()).toBe(true),
    )
    await wrapper.find('[data-testid="oj-manage-auth"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="oj-auth-dialog"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="revoke-auth"]') as HTMLButtonElement).click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    clickConfirm()
    await vi.waitFor(() => expect(toasts).toContain(failureDetail))
    expect(document.querySelector('[data-testid="oj-auth-dialog"]')).toBeTruthy()
    wrapper.unmount()
    window.removeEventListener("show-toast", onToast)
  })
})
