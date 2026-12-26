/**
 * 个人主页参数切换（独立验证）：A 晚到的统计 / 热力图 / 班级响应不得覆盖 B；
 * 切到失败（404 / 403）或 B 的派生数据失败时，旧用户的已验证数据必须清空。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { flushPromises, mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { createMemoryHistory, createRouter, type Router } from "vue-router"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import {
  CLASS_STATS,
  HEATMAP,
  USER_DETAIL,
  USER_STATISTICS,
  problemResponse,
  userTeamResponse,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const A_ID = "01930000-0000-7000-8000-000000000111"
const B_ID = "01930000-0000-7000-8000-000000000222"
const VIEWER_ID = "01930000-0000-7000-8000-000000000999"
const CLASS_A = { id: "01930000-0000-7000-8000-000000000311", name: "甲班" }
const CLASS_B = { id: "01930000-0000-7000-8000-000000000322", name: "乙班" }

const PROFILE_A = {
  ...USER_DETAIL,
  id: A_ID,
  name: "甲同学",
  username: "a_user",
  admin_class: CLASS_A,
  elective_class: null,
  oj_accounts: [{ platform: "CODEFORCES", username: "alice" }],
}
const PROFILE_B = {
  ...USER_DETAIL,
  id: B_ID,
  name: "乙同学",
  username: "b_user",
  admin_class: CLASS_B,
  elective_class: null,
  oj_accounts: [{ platform: "QOJ", username: "bob" }],
}

const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const buildRouter = async (id: string): Promise<Router> => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/", component: { template: "<div />" } },
      { path: "/users/:id", name: "UserProfile", component: { template: "<div />" } },
      { path: "/:pathMatch(.*)*", component: { template: "<div />" } },
    ],
  })
  await router.push("/users/" + id)
  await router.isReady()
  return router
}

const mountPage = (router: Router) =>
  mount(UserProfilePage, {
    attachTo: document.body,
    global: {
      plugins: [router],
      stubs: {
        "font-awesome-icon": true,
        AppButton: { template: '<button v-bind="$attrs"><slot /></button>' },
      },
    },
  })

const detailOf = (profile: unknown) =>
  http.get("/api/users/:id", ({ params }) =>
    HttpResponse.json(params.id === A_ID ? PROFILE_A : params.id === B_ID ? PROFILE_B : profile),
  )

const teamOK = () => http.get("/api/users/:id/team", () => HttpResponse.json(userTeamResponse()))

/** 让 AC 明细可用，从而热力卡展示 totals 文本，便于区分两个用户的响应。 */
const heatmapWith = (submits: number) => ({
  ...HEATMAP,
  days: [{ date: "2026-12-08", submits, ac: submits }],
  totals: { submits, ac: submits },
  availability: {
    submit_history_available: true,
    ac_detail_available: true,
    excluded_platforms: [],
  },
})

describe("个人主页参数切换 · 派生数据与失败清理", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    useAuthStore().setSession({
      user: {
        id: VIEWER_ID,
        username: "viewer",
        name: "查看者",
        role: "STUDENT",
        student_id: null,
        avatar_url: "",
      },
      csrf_token: "a".repeat(64),
      must_change_password: false,
    })
  })

  it("A 晚到的统计 / 热力图 / 班级统计响应不会覆盖已经切到的 B", async () => {
    const lateStats = deferred()
    const lateHeatmap = deferred()
    const lateClass = deferred()
    const started = { stats: false, heatmap: false, cls: false }
    server.use(
      detailOf(null),
      http.get("/api/users/:id/statistics", async ({ params }) => {
        if (params.id === A_ID) {
          started.stats = true
          await lateStats.promise
          return HttpResponse.json({ ...USER_STATISTICS, user_id: A_ID, solved_problems: 999 })
        }
        return HttpResponse.json({ ...USER_STATISTICS, user_id: B_ID, solved_problems: 77 })
      }),
      http.get("/api/users/:id/statistics/heatmap", async ({ params }) => {
        if (params.id === A_ID) {
          started.heatmap = true
          await lateHeatmap.promise
          return HttpResponse.json(heatmapWith(555))
        }
        return HttpResponse.json(heatmapWith(222))
      }),
      http.get("/api/classes/:id/statistics", async ({ params }) => {
        if (params.id === CLASS_A.id) {
          started.cls = true
          await lateClass.promise
          return HttpResponse.json({ ...CLASS_STATS, class_id: CLASS_A.id, member_count: 111 })
        }
        return HttpResponse.json({ ...CLASS_STATS, class_id: CLASS_B.id, member_count: 777 })
      }),
      teamOK(),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.text()).toContain("甲同学"))
    await vi.waitFor(() => expect(started.stats && started.heatmap && started.cls).toBe(true))

    await router.push("/users/" + B_ID)
    await vi.waitFor(() => expect(wrapper.text()).toContain("乙同学"))
    await vi.waitFor(() => expect(wrapper.get('[data-testid="stat-solved"]').text()).toBe("77"))
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="stats-heatmap"]').text()).toContain("222"),
    )
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="user-class-card"]').text()).toContain("777"),
    )
    expect(wrapper.text()).not.toContain("999")
    expect(wrapper.text()).not.toContain("555")
    expect(wrapper.text()).not.toContain("111")

    lateStats.resolve()
    lateHeatmap.resolve()
    lateClass.resolve()
    await flushPromises()
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(wrapper.text()).toContain("乙同学")
    expect(wrapper.get('[data-testid="stat-solved"]').text()).toBe("77")
    expect(wrapper.get('[data-testid="stats-heatmap"]').text()).toContain("222")
    expect(wrapper.get('[data-testid="user-class-card"]').text()).toContain("777")
    expect(wrapper.text()).not.toContain("999")
    expect(wrapper.text()).not.toContain("555")
    expect(wrapper.text()).not.toContain("111")
    expect(wrapper.text()).not.toContain("甲同学")
    expect(wrapper.text()).not.toContain("a_user")
    expect(wrapper.text()).not.toContain("alice")
    expect(wrapper.find('a[href="https://codeforces.com/profile/alice"]').exists()).toBe(false)
    wrapper.unmount()
  })

  const seedAWithDerivedData = () => [
    http.get("/api/users/:id/statistics", () =>
      HttpResponse.json({ ...USER_STATISTICS, user_id: A_ID, solved_problems: 888 }),
    ),
    http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(heatmapWith(555))),
    http.get("/api/classes/:id/statistics", () =>
      HttpResponse.json({ ...CLASS_STATS, class_id: CLASS_A.id, member_count: 111 }),
    ),
    teamOK(),
  ]

  const waitForAWithDerivedData = async (wrapper: ReturnType<typeof mountPage>) => {
    await vi.waitFor(() => expect(wrapper.text()).toContain("甲同学"))
    await vi.waitFor(() => expect(wrapper.get('[data-testid="stat-solved"]').text()).toBe("888"))
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="stats-heatmap"]').text()).toContain("555"),
    )
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="user-class-card"]').text()).toContain("111"),
    )
    expect(wrapper.find('a[href="https://codeforces.com/profile/alice"]').exists()).toBe(true)
  }

  const expectNoAEntities = (wrapper: ReturnType<typeof mountPage>) => {
    expect(wrapper.text()).not.toContain("甲同学")
    expect(wrapper.text()).not.toContain("a_user")
    expect(wrapper.text()).not.toContain("alice")
    expect(wrapper.text()).not.toContain("888")
    expect(wrapper.text()).not.toContain("555")
    expect(wrapper.text()).not.toContain("111")
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-oj-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="stat-solved"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="stats-heatmap"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-class-card"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="user-team-card"]').exists()).toBe(false)
    expect(wrapper.find('a[href="https://codeforces.com/profile/alice"]').exists()).toBe(false)
  }

  it("切到 B 时 B 详情 404：清空 A 的身份、外链、统计、热力图、班级与团队，显示错误态", async () => {
    server.use(
      http.get("/api/users/:id", ({ params }) => {
        if (params.id === A_ID) return HttpResponse.json(PROFILE_A)
        return problemResponse(404, "NOT_FOUND", "用户不存在或已被删除。")
      }),
      ...seedAWithDerivedData(),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await waitForAWithDerivedData(wrapper)
    expect(wrapper.find('[data-testid="user-team-card"]').exists()).toBe(true)

    await router.push("/users/" + B_ID)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expectNoAEntities(wrapper)
    expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("切到 B 时 B 详情 403：显示无权限并清空 A 的全部展示", async () => {
    server.use(
      http.get("/api/users/:id", ({ params }) => {
        if (params.id === A_ID) return HttpResponse.json(PROFILE_A)
        return problemResponse(403, "FORBIDDEN", "无权查看")
      }),
      ...seedAWithDerivedData(),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await waitForAWithDerivedData(wrapper)

    await router.push("/users/" + B_ID)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expectNoAEntities(wrapper)
    expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("B 身份成功但 B 统计与班级失败：展示 B 身份和各自错误，不出现 A 的旧数字", async () => {
    server.use(
      detailOf(null),
      http.get("/api/users/:id/statistics", ({ params }) => {
        if (params.id === A_ID)
          return HttpResponse.json({ ...USER_STATISTICS, user_id: A_ID, solved_problems: 888 })
        return problemResponse(500, "INTERNAL", "统计服务暂时不可用")
      }),
      http.get("/api/users/:id/statistics/heatmap", ({ params }) =>
        params.id === A_ID
          ? HttpResponse.json(heatmapWith(555))
          : HttpResponse.json(heatmapWith(222)),
      ),
      http.get("/api/classes/:id/statistics", ({ params }) => {
        if (params.id === CLASS_A.id)
          return HttpResponse.json({ ...CLASS_STATS, class_id: CLASS_A.id, member_count: 111 })
        return problemResponse(500, "INTERNAL", "班级统计暂时不可用")
      }),
      teamOK(),
    )
    const router = await buildRouter(A_ID)
    const wrapper = mountPage(router)
    await waitForAWithDerivedData(wrapper)

    await router.push("/users/" + B_ID)
    await vi.waitFor(() => expect(wrapper.text()).toContain("乙同学"))
    await vi.waitFor(() => expect(wrapper.findAll('[data-testid="error-state"]')).toHaveLength(2))
    expect(wrapper.get('[data-testid="stats-heatmap"]').text()).toContain("222")
    expect(wrapper.find('[data-testid="stat-solved"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("888")
    expect(wrapper.text()).not.toContain("555")
    expect(wrapper.text()).not.toContain("111")
    expect(wrapper.text()).not.toContain("甲同学")
    expect(wrapper.text()).not.toContain("a_user")
    wrapper.unmount()
  })
})
