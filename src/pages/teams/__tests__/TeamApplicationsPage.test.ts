/**
 * 入队申请页（W4-11）：我的申请自动清红点 / 撤回 / 组长审批 / 拒绝必填理由 / 教师无审批 Tab。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import {
  APPLICATION_MINE_APPROVED,
  APPLICATION_PENDING,
  MINE_APPLICATIONS,
  REVIEW_APPLICATIONS,
  teamApplicationsPage,
} from "@/test/msw/teamHandlers"
import TeamApplicationsPage from "@/pages/teams/TeamApplicationsPage.vue"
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
}

const mountPage = () => mount(TeamApplicationsPage, { attachTo: document.body, global: { stubs } })

const signIn = (role: "STUDENT" | "TEACHER" | "ADMIN" | "ASSISTANT") => {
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

describe("入队申请页（W4-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    toastMessages.length = 0
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.params = {}
    mocks.route.query = {}
  })

  it("我的申请：展示状态、自动标记已处理未读（清红点）、可撤回 PENDING", async () => {
    const viewed: string[] = []
    let deletes = 0
    server.use(
      http.get("/api/team-applications", () =>
        HttpResponse.json(teamApplicationsPage(MINE_APPLICATIONS)),
      ),
      http.post("/api/team-applications/:id/viewed", ({ params }) => {
        viewed.push(String(params.id))
        return HttpResponse.json({ ...APPLICATION_MINE_APPROVED, viewed_by_applicant: true })
      }),
      http.delete("/api/team-applications/:id", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("想加入二队"))
    expect(wrapper.text()).toContain("待审批")
    expect(wrapper.text()).toContain("已通过")
    expect(wrapper.text()).toContain("已拒绝")

    await vi.waitFor(() => expect(viewed).toContain(APPLICATION_MINE_APPROVED.id))

    await wrapper.find('[data-testid="withdraw-application"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deletes).toBe(1))
    await vi.waitFor(() => expect(toastMessages.join(" ")).toContain("已撤回申请"))
    wrapper.unmount()
  })

  it("组长审批：通过二次确认后 PATCH APPROVE", async () => {
    const bodies: Array<{ decision?: string; reason?: string }> = []
    server.use(
      http.get("/api/team-applications", ({ request }) => {
        const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
        return HttpResponse.json(
          teamApplicationsPage(scope === "REVIEW" ? REVIEW_APPLICATIONS : MINE_APPLICATIONS),
        )
      }),
      http.patch("/api/team-applications/:id", async ({ request }) => {
        bodies.push((await request.json()) as { decision?: string; reason?: string })
        return HttpResponse.json({ ...APPLICATION_PENDING, status: "APPROVED" })
      }),
    )
    mocks.route.query = { scope: "REVIEW" }
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))
    await wrapper.find('[data-testid="approve-application"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(bodies.length).toBe(1))
    expect(bodies[0].decision).toBe("APPROVE")
    await vi.waitFor(() => expect(toastMessages.join(" ")).toContain("已通过申请"))
    wrapper.unmount()
  })

  it("拒绝：理由必填，填完后 PATCH REJECT 并带理由", async () => {
    const bodies: Array<{ decision?: string; reason?: string }> = []
    server.use(
      http.get("/api/team-applications", ({ request }) => {
        const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
        return HttpResponse.json(
          teamApplicationsPage(scope === "REVIEW" ? REVIEW_APPLICATIONS : MINE_APPLICATIONS),
        )
      }),
      http.patch("/api/team-applications/:id", async ({ request }) => {
        bodies.push((await request.json()) as { decision?: string; reason?: string })
        return HttpResponse.json({ ...APPLICATION_PENDING, status: "REJECTED" })
      }),
    )
    mocks.route.query = { scope: "REVIEW" }
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))
    await wrapper.find('[data-testid="reject-application"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="reject-reason"]')).toBeTruthy(),
    )
    const button = document.querySelector('[data-testid="reject-confirm"]') as HTMLButtonElement
    expect(button.disabled).toBe(true)

    const reason = document.querySelector('[data-testid="reject-reason"]') as HTMLTextAreaElement
    reason.value = "暂时不缺人"
    reason.dispatchEvent(new Event("input"))
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    button.click()
    await vi.waitFor(() => expect(bodies.length).toBe(1))
    expect(bodies[0].decision).toBe("REJECT")
    expect(bodies[0].reason).toBe("暂时不缺人")
    wrapper.unmount()
  })

  it("教师：不显示待审批 Tab，也不请求 REVIEW（避免 403）", async () => {
    const scopes: string[] = []
    server.use(
      http.get("/api/team-applications", ({ request }) => {
        const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
        scopes.push(scope)
        return HttpResponse.json(teamApplicationsPage([]))
      }),
    )
    mocks.route.query = { scope: "REVIEW" }
    signIn("TEACHER")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(scopes.length).toBe(1))
    expect(scopes.every((scope) => scope === "MINE")).toBe(true)
    expect(wrapper.find('[data-testid="tab-review"]').exists()).toBe(false)
    // 等首屏请求落地再卸载，避免请求未 settle 就去掉 MSW handler
    await new Promise((resolve) => setTimeout(resolve, 20))
    wrapper.unmount()
  })
})
