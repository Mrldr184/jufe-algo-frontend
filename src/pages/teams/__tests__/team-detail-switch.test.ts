/**
 * 团队详情同路由参数切换（/teams/A → /teams/B）：重新按新 id 请求、旧团队立即清空、
 * 晚到的旧响应不能覆盖当前团队。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { nextTick } from "vue"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter } from "vue-router"
import { delay, http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import {
  APPLICATION_PENDING,
  TEAM_A,
  TEAM_B,
  TEAM_STATISTICS,
  teamApplicationsPage,
  teamMemberList,
  teamWithRole,
} from "@/test/msw/teamHandlers"
import TeamDetailPage from "@/pages/teams/TeamDetailPage.vue"
import { useAuthStore } from "@/shared/stores/auth"

const buildRouter = async (path: string) => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/teams", component: { template: "<div />" } },
      { path: "/teams/applications", component: { template: "<div />" } },
      { path: "/teams/:id", component: { template: "<div />" } },
      { path: "/users/:id", component: { template: "<div />" } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return router
}

const APPLICATION_A = APPLICATION_PENDING
const APPLICATION_B = {
  ...APPLICATION_PENDING,
  id: "01930000-0000-7000-8000-000000000906",
  team_id: TEAM_B.id,
  team_name: TEAM_B.name,
  user: {
    ...APPLICATION_PENDING.user,
    id: "01930000-0000-7000-8000-000000000708",
    username: "s20230008",
    name: "周八",
  },
  reason: "想一起练动态规划",
}

const signIn = (role: "STUDENT" | "ADMIN" = "STUDENT"): void => {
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

const mountPage = (router: Awaited<ReturnType<typeof buildRouter>>) =>
  mount(TeamDetailPage, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

interface ServeOptions {
  aDelay?: number
  bDelay?: number
  /** 按 REVIEW 请求序号给延迟（用于构造旧队待审批晚回） */
  reviewDelays?: number[]
  /** 团队 A 前 N 次详情请求返回 500（构造 ErrorState 重试） */
  aFailures?: number
  /** 团队 A 详情固定返回 403（无权限） */
  aForbidden?: boolean
  /** 团队 A 返回的当前用户队内角色 */
  aRole?: "LEADER" | "MEMBER"
}

const serveTeams = (options: ServeOptions = {}): { seen: string[]; reviewRequests: string[] } => {
  const seen: string[] = []
  const reviewRequests: string[] = []
  const teamById = (id: string) => (id === TEAM_B.id ? TEAM_B : TEAM_A)
  let aAttempts = 0
  server.use(
    http.get("/api/teams/:id", async ({ params }) => {
      const id = String(params.id)
      seen.push(id)
      if (id === TEAM_A.id) {
        aAttempts += 1
        if (options.aFailures && aAttempts <= options.aFailures) {
          return problemResponse(500, "INTERNAL", "团队服务暂时不可用")
        }
        if (options.aForbidden) return problemResponse(403, "FORBIDDEN", "没有访问权限。")
        if (options.aDelay) await delay(options.aDelay)
        return HttpResponse.json(options.aRole ? teamWithRole(TEAM_A, options.aRole) : TEAM_A)
      }
      if (id === TEAM_B.id) {
        if (options.bDelay) await delay(options.bDelay)
        return HttpResponse.json(TEAM_B)
      }
      return problemResponse(404, "NOT_FOUND", "团队不存在。")
    }),
    http.get("/api/teams/:id/members", () => HttpResponse.json(teamMemberList())),
    http.get("/api/teams/:id/statistics", ({ params }) => {
      const id = String(params.id)
      const team = teamById(id)
      return HttpResponse.json({ ...TEAM_STATISTICS, team_id: team.id, team_name: team.name })
    }),
    http.get("/api/team-applications", async ({ request }) => {
      const scope = new URL(request.url).searchParams.get("scope") ?? "MINE"
      if (scope !== "REVIEW") return HttpResponse.json(teamApplicationsPage([]))
      const index = reviewRequests.length
      reviewRequests.push(new URL(request.url).search)
      const waitMs = options.reviewDelays?.[index] ?? 0
      if (waitMs > 0) await delay(waitMs)
      return HttpResponse.json(teamApplicationsPage([APPLICATION_A, APPLICATION_B]))
    }),
  )
  return { seen, reviewRequests }
}

describe("团队详情：同路由参数切换", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    signIn()
  })

  it("A→B：切换瞬间旧团队立即消失，重新请求 B 并只显示 B", async () => {
    const { seen } = serveTeams({ bDelay: 60 })
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEAM_A.name))
    expect(wrapper.text()).toContain(TEAM_A.intro)

    await router.push("/teams/" + TEAM_B.id)
    await nextTick()
    expect(wrapper.text()).not.toContain(TEAM_A.name)
    expect(wrapper.text()).not.toContain(TEAM_A.intro)

    await vi.waitFor(() => expect(wrapper.text()).toContain(TEAM_B.name))
    expect(wrapper.text()).toContain(TEAM_B.intro)
    expect(wrapper.text()).not.toContain(TEAM_A.name)
    await new Promise((resolve) => setTimeout(resolve, 120))
    expect(wrapper.text()).toContain(TEAM_B.name)
    expect(wrapper.text()).not.toContain(TEAM_A.name)
    expect(seen).toEqual([TEAM_A.id, TEAM_B.id])
    wrapper.unmount()
  })

  it("A 先发后回：B 已显示后，晚到的 A 响应被丢弃", async () => {
    const { seen } = serveTeams({ aDelay: 140, bDelay: 10 })
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(seen).toContain(TEAM_A.id))

    await router.push("/teams/" + TEAM_B.id)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEAM_B.name))
    expect(wrapper.text()).not.toContain(TEAM_A.name)

    await new Promise((resolve) => setTimeout(resolve, 200))
    expect(wrapper.text()).toContain(TEAM_B.name)
    expect(wrapper.text()).not.toContain(TEAM_A.name)
    expect(seen).toEqual([TEAM_A.id, TEAM_B.id])
    wrapper.unmount()
  })

  it("切到不存在的团队：显示 404 空态，不保留上一团队", async () => {
    serveTeams()
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEAM_A.name))

    await router.push("/teams/missing")
    await vi.waitFor(() => expect(wrapper.text()).toContain("团队不存在或已失效"))
    expect(wrapper.text()).not.toContain(TEAM_A.name)
    wrapper.unmount()
  })

  it("管理员 A→B：待审批区随新 teamId 重新请求，只显示 B 队申请", async () => {
    signIn("ADMIN")
    const { seen, reviewRequests } = serveTeams()
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))
    expect(wrapper.text()).not.toContain("周八")
    const before = reviewRequests.length

    await router.push("/teams/" + TEAM_B.id)
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEAM_B.name))
    await vi.waitFor(() => expect(wrapper.text()).toContain("周八"))
    expect(wrapper.text()).not.toContain("孙七")
    expect(seen).toEqual([TEAM_A.id, TEAM_B.id])
    expect(reviewRequests.length).toBeGreaterThan(before)
    wrapper.unmount()
  })

  it("管理员 A→B：A 队待审批晚回不覆盖 B 队申请", async () => {
    signIn("ADMIN")
    const { reviewRequests } = serveTeams({ reviewDelays: [140, 10] })
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(reviewRequests.length).toBeGreaterThanOrEqual(1))

    await router.push("/teams/" + TEAM_B.id)
    await vi.waitFor(() => expect(wrapper.text()).toContain("周八"))
    expect(wrapper.text()).not.toContain("孙七")

    await new Promise((resolve) => setTimeout(resolve, 220))
    expect(wrapper.text()).toContain("周八")
    expect(wrapper.text()).not.toContain("孙七")
    expect(reviewRequests.length).toBe(2)
    wrapper.unmount()
  })

  it("管理员刷新：待审批区重新请求并继续显示当前队申请", async () => {
    signIn("ADMIN")
    const { reviewRequests } = serveTeams()
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="refresh-team"]').attributes("disabled")).toBeUndefined(),
    )
    const before = reviewRequests.length

    await wrapper.get('[data-testid="refresh-team"]').trigger("click")
    await vi.waitFor(() => expect(reviewRequests.length).toBeGreaterThan(before))
    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))
    expect(wrapper.text()).not.toContain("周八")
    wrapper.unmount()
  })

  it("管理员首次加载失败后重试成功：ErrorState 重试后补取待审批", async () => {
    signIn("ADMIN")
    const { seen, reviewRequests } = serveTeams({ aFailures: 1 })
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain("团队加载失败"))
    expect(reviewRequests.length).toBe(0)

    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEAM_A.name))
    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))
    expect(reviewRequests.length).toBe(1)
    expect(seen).toEqual([TEAM_A.id, TEAM_A.id])
    wrapper.unmount()
  })

  it("组长首次加载失败后重试成功：权限就绪后补取待审批", async () => {
    const { seen, reviewRequests } = serveTeams({ aFailures: 1, aRole: "LEADER" })
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain("团队加载失败"))
    expect(reviewRequests.length).toBe(0)

    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(TEAM_A.name))
    await vi.waitFor(() => expect(wrapper.text()).toContain("孙七"))
    expect(reviewRequests.length).toBe(1)
    expect(seen).toEqual([TEAM_A.id, TEAM_A.id])
    wrapper.unmount()
  })

  it("管理员 404：待审批不发 REVIEW 请求", async () => {
    signIn("ADMIN")
    const { reviewRequests } = serveTeams()
    const router = await buildRouter("/teams/missing")
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain("团队不存在或已失效"))
    expect(reviewRequests.length).toBe(0)
    wrapper.unmount()
  })

  it("管理员 403：待审批不发 REVIEW 请求", async () => {
    signIn("ADMIN")
    const { reviewRequests } = serveTeams({ aForbidden: true })
    const router = await buildRouter("/teams/" + TEAM_A.id)
    const wrapper = mountPage(router)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(reviewRequests.length).toBe(0)
    wrapper.unmount()
  })
})
