/**
 * 团队列表页（W4-11）：列表/我的团队置顶/搜索/申请错误映射/撤回/教师隐藏入口。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { defineComponent, onMounted, onUnmounted } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { onTeamBadgeUpdated, useTeamBadge } from "@/features/team"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import {
  APPLICATION_MINE_APPROVED,
  APPLICATION_MINE_PENDING,
  TEAM_A,
  TEAM_B,
  teamApplicationsPage,
  teamWithRole,
  teamsPage,
} from "@/test/msw/teamHandlers"
import TeamsPage from "@/pages/teams/TeamsPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  route: { params: {} as Record<string, string>, query: {} as Record<string, string> },
}))

vi.mock("vue-router", () => ({
  useRouter: () => ({ push: mocks.push, replace: mocks.replace }),
  useRoute: () => mocks.route,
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

const mountPage = () => mount(TeamsPage, { attachTo: document.body, global: { stubs } })

/** 侧栏红点契约的替身：App.vue 同样是「挂载即拉一次，收到红点事件再拉一次」 */
const BadgeProbe = defineComponent({
  setup() {
    const { total, refresh } = useTeamBadge()
    let off = (): void => {}
    onMounted(() => {
      void refresh()
      off = onTeamBadgeUpdated(() => {
        void refresh()
      })
    })
    onUnmounted(() => off())
    return { total }
  },
  template: '<span data-testid="badge-probe">{{ total }}</span>',
})

const mountPageWithBadge = () =>
  mount(
    defineComponent({
      components: { TeamsPage, BadgeProbe },
      template: "<div><BadgeProbe /><TeamsPage /></div>",
    }),
    { attachTo: document.body, global: { stubs } },
  )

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

const listHandler = (items: Parameters<typeof teamsPage>[0]) =>
  http.get("/api/teams", () => HttpResponse.json(teamsPage(items)))

describe("团队列表页（W4-11）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    toastMessages.length = 0
    mocks.push.mockClear()
    mocks.replace.mockClear()
  })

  it("学生：我的团队置顶并标记、已在队里时其他队不给申请按钮、隐藏建队", async () => {
    server.use(
      listHandler([TEAM_B, teamWithRole(TEAM_A, "MEMBER")]),
      http.get("/api/team-applications", () => HttpResponse.json(teamApplicationsPage([]))),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))

    expect(wrapper.text()).toContain("算法二队")
    expect(wrapper.text().indexOf("算法一队")).toBeLessThan(wrapper.text().indexOf("算法二队"))
    expect(wrapper.text()).toContain("我的团队")
    expect(wrapper.find('[data-testid="create-team"]').exists()).toBe(false)
    // 一人一队：已在算法一队，算法二队的「申请加入」点了必然 409，不给
    expect(wrapper.findAll('[data-testid="apply-team"]').length).toBe(0)
    wrapper.unmount()
  })

  it("未入队：非成员团队都出现「申请加入」", async () => {
    server.use(
      listHandler([TEAM_A, TEAM_B]),
      http.get("/api/team-applications", () => HttpResponse.json(teamApplicationsPage([]))),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    expect(wrapper.findAll('[data-testid="apply-team"]').length).toBe(2)
    wrapper.unmount()
  })

  it("教师：隐藏建队与申请入口，显示只读说明", async () => {
    server.use(
      listHandler([TEAM_A, TEAM_B]),
      http.get("/api/team-applications", () => HttpResponse.json(teamApplicationsPage([]))),
    )
    signIn("TEACHER")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    expect(wrapper.find('[data-testid="create-team"]').exists()).toBe(false)
    expect(wrapper.findAll('[data-testid="apply-team"]').length).toBe(0)
    wrapper.unmount()
  })

  it("空列表：空态给「还没有团队」+ 创建团队，点击打开创建弹窗", async () => {
    let calls = 0
    server.use(
      http.get("/api/teams", () => {
        calls += 1
        return HttpResponse.json(teamsPage([]))
      }),
      http.get("/api/team-applications", () => HttpResponse.json(teamApplicationsPage([]))),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    // 先等列表请求落地，避开 onMounted 前的空态闪现
    await vi.waitFor(() => expect(calls).toBeGreaterThanOrEqual(1))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="empty-create-team"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain("还没有团队")
    await wrapper.find('[data-testid="empty-create-team"]').trigger("click")
    await vi.waitFor(() => expect(document.querySelector('[data-testid="team-name"]')).toBeTruthy())
    wrapper.unmount()
  })

  it("搜索：点击搜索后 keyword 参数传给接口", async () => {
    let seenKeyword = ""
    server.use(
      http.get("/api/teams", ({ request }) => {
        seenKeyword = new URL(request.url).searchParams.get("keyword") ?? ""
        return HttpResponse.json(teamsPage([TEAM_A]))
      }),
      http.get("/api/team-applications", () => HttpResponse.json(teamApplicationsPage([]))),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    await wrapper.find('[data-testid="team-keyword"]').setValue("算法")
    await wrapper.find('[data-testid="search-teams"]').trigger("click")
    await vi.waitFor(() => expect(seenKeyword).toBe("算法"))
    wrapper.unmount()
  })

  it("申请 409 FAILED_PRECONDITION：提示一人一队/满员（detail 为空时兜底映射）", async () => {
    server.use(
      listHandler([TEAM_A]),
      http.get("/api/team-applications", () => HttpResponse.json(teamApplicationsPage([]))),
      http.post("/api/team-applications", () => problemResponse(409, "FAILED_PRECONDITION", "")),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    await wrapper.find('[data-testid="apply-team"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="apply-submit"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="apply-submit"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(document.body.textContent ?? "").toContain("已满员/已解散"))
    wrapper.unmount()
  })

  it("已处理未读：点「知道了」把申请标已读、侧栏红点归零，再次进入不再提示", async () => {
    const viewed: string[] = []
    let updates = 1
    server.use(
      listHandler([TEAM_A, teamWithRole(TEAM_B, "MEMBER")]),
      http.get("/api/team-applications", () =>
        HttpResponse.json(
          teamApplicationsPage([
            { ...APPLICATION_MINE_APPROVED, viewed_by_applicant: viewed.length > 0 },
          ]),
        ),
      ),
      http.post("/api/team-applications/:id/viewed", ({ params }) => {
        viewed.push(String(params.id))
        updates = 0
        return HttpResponse.json({ ...APPLICATION_MINE_APPROVED, viewed_by_applicant: true })
      }),
      http.get("/api/team-badge-counts", () =>
        HttpResponse.json({ pending_applications: 0, application_updates: updates }),
      ),
    )
    signIn("STUDENT")
    const wrapper = mountPageWithBadge()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法二队"))
    await vi.waitFor(() => expect(wrapper.get('[data-testid="badge-probe"]').text()).toBe("1"))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="application-result"]').exists()).toBe(true),
    )

    await wrapper.find('[data-testid="ack-application-result"]').trigger("click")

    await vi.waitFor(() => expect(viewed).toEqual([APPLICATION_MINE_APPROVED.id]))
    await vi.waitFor(() => expect(wrapper.get('[data-testid="badge-probe"]').text()).toBe("0"))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="application-result"]').exists()).toBe(false),
    )
    wrapper.unmount()

    // 再次进入：接口已返回 viewed_by_applicant=true，提示与红点都不该再出现
    const again = mountPageWithBadge()
    await vi.waitFor(() => expect(again.text()).toContain("算法二队"))
    expect(again.find('[data-testid="application-result"]').exists()).toBe(false)
    expect(again.get('[data-testid="badge-probe"]').text()).toBe("0")
    again.unmount()
  })

  it("撤回申请：二次确认后 DELETE 并提示", async () => {
    let deletes = 0
    server.use(
      listHandler([TEAM_A]),
      http.get("/api/team-applications", () =>
        HttpResponse.json(teamApplicationsPage([APPLICATION_MINE_PENDING])),
      ),
      http.delete("/api/team-applications/:id", () => {
        deletes += 1
        return new HttpResponse(null, { status: 204 })
      }),
    )
    signIn("STUDENT")
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("算法一队"))
    await wrapper.find('[data-testid="withdraw-application"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="confirm-ok"]')).toBeTruthy(),
    )
    ;(document.querySelector('[data-testid="confirm-ok"]') as HTMLButtonElement).click()
    await vi.waitFor(() => expect(deletes).toBe(1))
    await vi.waitFor(() => expect(toastMessages.join(" ")).toContain("已撤回申请"))
    wrapper.unmount()
  })
})
