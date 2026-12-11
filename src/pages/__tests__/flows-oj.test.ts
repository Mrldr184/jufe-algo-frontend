/**
 * W6-06 页面级 MSW 流程：OJ 绑定成功（列表刷新）与解绑成功（二次确认后数据消失）。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import MeOjPage from "@/pages/me/oj/MeOjPage.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { OJ_ACCOUNT_CF, ojAccountsList, SESSION_PAYLOAD } from "@/test/msw/handlers"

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

describe("OJ 绑定/解绑流程（页面级 MSW，W6-06）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.style.overflow = ""
  })

  it("绑定成功：弹窗提交后列表重新拉取并显示新用户名、已绑定计数 +1", async () => {
    seedStudent()
    const accounts: Record<string, unknown>[] = []
    let body: Record<string, unknown> | null = null
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList(accounts as never))),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
      http.post("/api/oj-accounts", async ({ request }) => {
        body = (await request.json()) as Record<string, unknown>
        const created = {
          ...OJ_ACCOUNT_CF,
          platform: "CODEFORCES",
          username: "new_handle",
          status: "QUEUED",
        }
        accounts.push(created)
        return HttpResponse.json(created, { status: 201 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.findAll("[data-testid='oj-bind']").length).toBeGreaterThan(0),
    )
    expect(wrapper.text()).toContain("已绑定 0 / 6")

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
    expect(wrapper.text()).toContain("已绑定 1 / 6")
    expect(body).toEqual({ platform: "CODEFORCES", username: "new_handle" })
    wrapper.unmount()
  })

  it("解绑成功：二次确认后 DELETE，列表回到「未绑定」且计数归零", async () => {
    seedStudent()
    const accounts: Record<string, unknown>[] = [
      OJ_ACCOUNT_CF as unknown as Record<string, unknown>,
    ]
    let deletes = 0
    server.use(
      http.get("/api/oj-accounts", () => HttpResponse.json(ojAccountsList(accounts as never))),
      http.get("/api/plugin-authorizations", () => HttpResponse.json({ items: [] })),
      http.delete("/api/oj-accounts/:id", ({ params }) => {
        deletes += 1
        const index = accounts.findIndex((item) => item.id === params.id)
        if (index >= 0) accounts.splice(index, 1)
        return new HttpResponse(null, { status: 204 })
      }),
    )
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("tourist"))
    expect(wrapper.text()).toContain("已绑定 1 / 6")

    await wrapper.find("[data-testid='oj-unbind']").trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector("[data-testid='confirm-ok']")).toBeTruthy(),
    )
    ;(document.querySelector("[data-testid='confirm-ok']") as HTMLButtonElement).dispatchEvent(
      new MouseEvent("click", { bubbles: true }),
    )

    await vi.waitFor(() => expect(deletes).toBe(1))
    await vi.waitFor(() => expect(wrapper.text()).not.toContain("tourist"))
    expect(wrapper.text()).toContain("已绑定 0 / 6")
    expect(wrapper.text()).toContain("未绑定")
    wrapper.unmount()
  })
})
