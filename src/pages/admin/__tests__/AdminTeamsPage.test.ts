/**
 * 后台团队治理页（W4-11）：仅管理员 / 列表 / 状态过滤 / 强制解散 / 成员移出。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { teamHandlers } from "@/test/msw/teamHandlers"
import AdminTeamsPage from "@/pages/admin/teams/AdminTeamsPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  route: { params: {} as Record<string, string>, query: {} as Record<string, string> },
}))

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useRoute: () => mocks.route,
  RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
}))

const toastMessages: string[] = []
window.addEventListener("show-toast", (event) => {
  const detail = (event as CustomEvent<{ message?: string }>).detail
  if (detail?.message) toastMessages.push(detail.message)
})

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
  RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' },
}

const mountPage = () => mount(AdminTeamsPage, { attachTo: document.body, global: { stubs } })

const signIn = (role: "STUDENT" | "ADMIN") => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000001",
      username: "s20230001",
      name: "张三",
      role,
      student_id: null,
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

describe("后台团队治理页（W4-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    toastMessages.length = 0
    mocks.push.mockClear()
    mocks.replace.mockClear()
    server.use(...teamHandlers)
  })

  it("非管理员：整页 NoPermission，且不请求团队列表", async () => {
    let requests = 0
    server.use(
      http.get("/api/teams", () => {
        requests += 1
        return HttpResponse.json({ items: [] })
      }),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(requests).toBe(0)
    wrapper.unmount()
  })

  it("管理员：列出团队；强制解散需队名确认", async () => {
    signIn("ADMIN")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    expect(wrapper.findAll('[data-testid="admin-disband"]').length).toBeGreaterThan(0)

    await wrapper.findAll('[data-testid="admin-disband"]').at(0)!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="disband-name"]')).toBeTruthy(),
    )
    const input = document.querySelector('[data-testid="disband-name"]') as HTMLInputElement
    const button = document.querySelector('[data-testid="disband-confirm"]') as HTMLButtonElement
    input.value = "算法"
    input.dispatchEvent(new Event("input"))
    await vi.waitFor(() => expect(button.disabled).toBe(true))
    input.value = "算法一队"
    input.dispatchEvent(new Event("input"))
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    button.click()
    await vi.waitFor(() => expect(toastMessages.join(" ")).toContain("团队已解散"))
    wrapper.unmount()
  })

  it("状态过滤：已解散列表不显示强制解散", async () => {
    signIn("ADMIN")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    await wrapper.find('[data-testid="admin-status"]').setValue("DISBANDED")
    await vi.waitFor(() => {
      const rows = wrapper.findAll('[data-testid="data-row"]').map((row) => row.text())
      expect(rows.some((text) => text.includes("已解散队"))).toBe(true)
      expect(rows.some((text) => text.includes("算法一队"))).toBe(false)
      expect(wrapper.find('[role="region"]').attributes("aria-busy")).not.toBe("true")
    })
    expect(wrapper.findAll('[data-testid="admin-disband"]').length).toBe(0)
    wrapper.unmount()
  })

  it("成员移出：弹窗内二次确认后 DELETE", async () => {
    let deletes = 0
    server.use(
      http.delete("/api/teams/:id/members/:userId", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    signIn("ADMIN")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    await wrapper.findAll('[data-testid="admin-members"]').at(0)!.trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="kick-member"]')).toBeTruthy(),
    )
    const kick = document.querySelector('[data-testid="kick-member"]') as HTMLButtonElement
    kick.click()
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="admin-kick-confirm"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="admin-kick-confirm"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deletes).toBe(1))
    await vi.waitFor(() => expect(toastMessages.join(" ")).toContain("已移出成员"))
    wrapper.unmount()
  })
})
