/**
 * 入队申请页：我的申请自动清红点 / 撤回 / 组长审批 / 拒绝必填理由 / 教师无审批 Tab。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { http } from "msw"
import { json, noContent } from "@/test/msw/handlers"
import { server } from "@/test/msw/server"
import { createTestPinia, mountPage, signIn } from "@/test/helpers"
import {
  APPLICATION_MINE_APPROVED,
  APPLICATION_PENDING,
  MINE_APPLICATIONS,
  REVIEW_APPLICATIONS,
  teamApplicationsPage,
} from "@/test/msw/teamHandlers"
import TeamApplicationsPage from "@/pages/teams/TeamApplicationsPage.vue"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  route: { params: {} as Record<string, string>, query: {} as Record<string, string> },
}))

vi.mock("vue-router", async (importOriginal) => {
  const { mockRouterModule } = await import("@/test/helpers")
  return mockRouterModule(importOriginal, {
    push: mocks.push,
    replace: mocks.replace,
    route: mocks.route,
  })
})

const toastMessages: string[] = []
window.addEventListener("show-toast", (event) => {
  const detail = (event as CustomEvent<{ message?: string }>).detail
  if (detail?.message) toastMessages.push(detail.message)
})

describe("入队申请页（W4-11）", () => {
  beforeEach(() => {
    createTestPinia()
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
      http.get("/api/team-applications", () => json(teamApplicationsPage(MINE_APPLICATIONS))),
      http.post("/api/team-applications/:id/viewed", ({ params }) => {
        viewed.push(String(params.id))
        return json({ ...APPLICATION_MINE_APPROVED, viewed_by_applicant: true })
      }),
      http.delete("/api/team-applications/:id", () => {
        deletes += 1
        return noContent()
      }),
    )
    signIn("STUDENT")
    const wrapper = mountPage(TeamApplicationsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(APPLICATION_MINE_APPROVED.reason))
    const statuses = wrapper.findAll('[data-testid="application-status"]')
    expect(statuses.map((node) => node.attributes("data-status"))).toEqual([
      "PENDING",
      "APPROVED",
      "REJECTED",
    ])
    expect(statuses.every((node) => node.text().trim().length > 0)).toBe(true)

    await vi.waitFor(() => expect(viewed).toContain(APPLICATION_MINE_APPROVED.id))

    await wrapper.find('[data-testid="withdraw-application"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deletes).toBe(1))
    await vi.waitFor(() => expect(toastMessages).toHaveLength(1))
    expect(toastMessages[0]!.trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("组长审批：通过二次确认后 PATCH APPROVE", async () => {
    const bodies: Array<{ decision?: string; reason?: string }> = []
    server.use(
      http.get("/api/team-applications", ({ request }) => {
        const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
        return json(
          teamApplicationsPage(scope === "REVIEW" ? REVIEW_APPLICATIONS : MINE_APPLICATIONS),
        )
      }),
      http.patch("/api/team-applications/:id", async ({ request }) => {
        bodies.push((await request.json()) as { decision?: string; reason?: string })
        return json({ ...APPLICATION_PENDING, status: "APPROVED" })
      }),
    )
    mocks.route.query = { scope: "REVIEW" }
    signIn("STUDENT")
    const wrapper = mountPage(TeamApplicationsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(REVIEW_APPLICATIONS[0]!.user.name))
    await wrapper.find('[data-testid="approve-application"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(bodies.length).toBe(1))
    expect(bodies[0].decision).toBe("APPROVE")
    await vi.waitFor(() => expect(toastMessages).toHaveLength(1))
    expect(toastMessages[0]!.trim().length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("拒绝：理由必填，填完后 PATCH REJECT 并带理由", async () => {
    const bodies: Array<{ decision?: string; reason?: string }> = []
    server.use(
      http.get("/api/team-applications", ({ request }) => {
        const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
        return json(
          teamApplicationsPage(scope === "REVIEW" ? REVIEW_APPLICATIONS : MINE_APPLICATIONS),
        )
      }),
      http.patch("/api/team-applications/:id", async ({ request }) => {
        bodies.push((await request.json()) as { decision?: string; reason?: string })
        return json({ ...APPLICATION_PENDING, status: "REJECTED" })
      }),
    )
    mocks.route.query = { scope: "REVIEW" }
    signIn("STUDENT")
    const wrapper = mountPage(TeamApplicationsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(REVIEW_APPLICATIONS[0]!.user.name))
    await wrapper.find('[data-testid="reject-application"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="reject-reason"]')).toBeTruthy(),
    )
    const button = document.querySelector('[data-testid="reject-confirm"]') as HTMLButtonElement
    expect(button.disabled).toBe(true)

    const reasonText = "暂时不缺人"
    const reason = document.querySelector('[data-testid="reject-reason"]') as HTMLTextAreaElement
    reason.value = reasonText
    reason.dispatchEvent(new Event("input"))
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    button.click()
    await vi.waitFor(() => expect(bodies.length).toBe(1))
    expect(bodies[0].decision).toBe("REJECT")
    expect(bodies[0].reason).toBe(reasonText)
    wrapper.unmount()
  })

  it("教师：不显示待审批 Tab，也不请求 REVIEW（避免 403）", async () => {
    const scopes: string[] = []
    server.use(
      http.get("/api/team-applications", ({ request }) => {
        const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
        scopes.push(scope)
        return json(teamApplicationsPage([]))
      }),
    )
    mocks.route.query = { scope: "REVIEW" }
    signIn("TEACHER")
    const wrapper = mountPage(TeamApplicationsPage)
    await vi.waitFor(() => expect(scopes.length).toBe(1))
    expect(scopes.every((scope) => scope === "MINE")).toBe(true)
    expect(wrapper.find('[data-testid="tab-review"]').exists()).toBe(false)
    // 等首屏请求落地再卸载，避免请求未 settle 就去掉 MSW handler
    await new Promise((resolve) => setTimeout(resolve, 20))
    wrapper.unmount()
  })
})
