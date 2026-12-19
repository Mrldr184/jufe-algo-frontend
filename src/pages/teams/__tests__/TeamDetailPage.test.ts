/**
 * 团队详情页（W4-11）：组长治理 / 普通成员退出 / 教师只读 / 解散二次确认 /
 * 统计错误态重试 / 成员表不含学号邮箱。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import {
  APPLICATION_PENDING,
  teamHandlers,
  TEAM_A,
  TEAM_ID_A,
  TEAM_MEMBERS,
  TEAM_STATISTICS,
  teamApplicationsPage,
  teamWithRole,
} from "@/test/msw/teamHandlers"
import TeamDetailPage from "@/pages/teams/TeamDetailPage.vue"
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

const mountPage = () => mount(TeamDetailPage, { attachTo: document.body, global: { stubs } })

const signIn = (
  role: "STUDENT" | "TEACHER" | "ADMIN" | "ASSISTANT",
  id = "01930000-0000-7000-8000-000000000001",
) => {
  useAuthStore().setSession({
    user: {
      id,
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

const teamHandler = (team = TEAM_A) => http.get("/api/teams/:id", () => HttpResponse.json(team))

describe("团队详情页（W4-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    toastMessages.length = 0
    mocks.push.mockClear()
    mocks.replace.mockClear()
    mocks.route.params = { id: TEAM_ID_A }
    mocks.route.query = {}
    server.use(...teamHandlers)
  })

  it("组长：显示治理入口与待审批，成员表不含学号/邮箱", async () => {
    server.use(teamHandler(teamWithRole(TEAM_A, "LEADER")))
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))

    expect(wrapper.find('[data-testid="edit-team"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="disband-team"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="transfer-team"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="review-link"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="leave-team"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="kick-member"]').length).toBeGreaterThan(0)

    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))

    const headers = Array.from(document.querySelectorAll(".table th")).map(
      (th) => th.textContent?.trim() ?? "",
    )
    expect(headers.join("|")).not.toContain("学号")
    expect(headers.join("|")).not.toContain("邮箱")
    wrapper.unmount()
  })

  it("成员姓名后提供进入本站主页的链接", async () => {
    server.use(teamHandler(TEAM_A))
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("李四"))
    for (const member of TEAM_MEMBERS) {
      const link = wrapper.get(`a[aria-label="查看 ${member.name} 的主页"]`)
      expect(link.attributes("href")).toBe("/users/" + member.user_id)
    }
    wrapper.unmount()
  })

  it("普通成员：只能退出，不能治理/审批/申请", async () => {
    server.use(teamHandler(teamWithRole(TEAM_A, "MEMBER")))
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    expect(wrapper.find('[data-testid="leave-team"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="edit-team"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="disband-team"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="review-link"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="apply-team"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("待审批申请")
    wrapper.unmount()
  })

  it("教师：只读，无任何写入口", async () => {
    server.use(teamHandler(TEAM_A))
    signIn("TEACHER")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    expect(wrapper.find('[data-testid="apply-team"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="edit-team"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="leave-team"]').exists()).toBe(false)
    await vi.waitFor(() => expect(wrapper.text()).toContain("李四"))
    wrapper.unmount()
  })

  it("解散：必须输入完全一致的队名才提交", async () => {
    let disbandCalls = 0
    server.use(
      teamHandler(teamWithRole(TEAM_A, "LEADER")),
      http.post("/api/teams/:id/disband", async ({ request }) => {
        disbandCalls += 1
        const body = (await request.json()) as { confirm_name?: string }
        if (body.confirm_name !== TEAM_A.name) {
          return problemResponse(422, "UNPROCESSABLE", "队名不一致。")
        }
        return HttpResponse.json({ ...TEAM_A, status: "DISBANDED", member_count: 0 })
      }),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    await wrapper.find('[data-testid="disband-team"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="disband-name"]')).toBeTruthy(),
    )

    const input = document.querySelector('[data-testid="disband-name"]') as HTMLInputElement
    const button = document.querySelector('[data-testid="disband-confirm"]') as HTMLButtonElement
    input.value = "算法"
    input.dispatchEvent(new Event("input"))
    await vi.waitFor(() => expect(button.disabled).toBe(true))
    expect(disbandCalls).toBe(0)

    input.value = TEAM_A.name
    input.dispatchEvent(new Event("input"))
    await vi.waitFor(() => expect(button.disabled).toBe(false))
    button.click()
    await vi.waitFor(() => expect(disbandCalls).toBe(1))
    await vi.waitFor(() => expect(toastMessages.join(" ")).toContain("团队已解散"))
    expect(mocks.push).toHaveBeenCalledWith("/teams")
    wrapper.unmount()
  })

  it("统计错误态：卡片内错误条 + 重试只重拉统计", async () => {
    let statsCalls = 0
    server.use(
      teamHandler(TEAM_A),
      http.get("/api/teams/:id/statistics", () => {
        statsCalls += 1
        if (statsCalls === 1) return problemResponse(500, "INTERNAL", "统计快照生成中")
        return HttpResponse.json(TEAM_STATISTICS)
      }),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.text()).toContain("统计快照生成中")
    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() => expect(statsCalls).toBeGreaterThan(1))
    await vi.waitFor(() => expect(wrapper.text()).toContain("1,234"))
    wrapper.unmount()
  })

  it("非成员申请：成功后出现撤回入口并提示等待审批", async () => {
    server.use(
      teamHandler(TEAM_A),
      http.get("/api/team-applications", ({ request }) => {
        const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
        return HttpResponse.json(
          teamApplicationsPage(scope === "REVIEW" ? [APPLICATION_PENDING] : []),
        )
      }),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    await wrapper.find('[data-testid="apply-team"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="apply-submit"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="apply-submit"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(toastMessages.join(" ")).toContain("申请已提交"))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="withdraw-application"]').exists()).toBe(true),
    )
    wrapper.unmount()
  })
})
