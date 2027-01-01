/**
 * 新增页面的五态与关键口径（训练 / 他人主页 / 我的提交 / 收藏 /
 * 全组状态 / 后台首页 / 运维系统 / 后台文化 / 后台公告）。
 * 插件安装说明页由 qa-userscript-help.test.ts 单独覆盖（同一静态页不留两份测试）。
 *
 * 每个页面至少覆盖：成功渲染 + 错误或空态 +（可触发的）无权限；长文本由组件 LongText 承担。
 * MSW onUnhandledRequest=error，所以每个用例只 mock 该页真正会发的请求。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount, flushPromises } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import {
  ADMIN_CLASS,
  ADMIN_HEALTH,
  HEATMAP,
  PLATFORM_STATS,
  ROSTER_IMPORT_FAILED,
  USER_DETAIL,
  USER_STATISTICS,
  USER_TEAM,
  adminHealth,
  classStatistics,
  cultureArticle,
  emptyPage,
  healthSource,
  json,
  networkError,
  pageLinks,
  pageOf,
  problemResponse,
  submissionRow,
  submissionsPage,
  userDetail,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"
import { platformLabelOf } from "@/shared/utils/platform"
import { teamsPage } from "@/test/msw/teamHandlers"

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: {} as Record<string, string>,
  query: {} as Record<string, string>,
  routeName: "Test",
  routePath: "/test",
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRouter: () => ({
      push: routerState.push,
      replace: routerState.replace,
      currentRoute: { value: { name: "Test", params: routerState.params } },
    }),
    useRoute: () => ({
      name: routerState.routeName,
      path: routerState.routePath,
      params: routerState.params,
      query: routerState.query,
    }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

import TrainingPage from "@/pages/training/TrainingPage.vue"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import MySubmissionsPage from "@/pages/me/submissions/MySubmissionsPage.vue"
import RankPage from "@/pages/rank/RankPage.vue"
import AdminHomePage from "@/pages/admin/home/AdminHomePage.vue"
import AdminSystemPage from "@/pages/admin/system/AdminSystemPage.vue"
import AdminCulturePage from "@/pages/admin/culture/AdminCulturePage.vue"
import AdminBulletinsPage from "@/pages/admin/bulletins/AdminBulletinsPage.vue"

const stubs = {
  "font-awesome-icon": true,
  AppButton: { template: '<button v-bind="$attrs" @click="$emit(\'click\')"><slot /></button>' },
  ConfirmDialog: { template: "<div />" },
}

const mountPage = (component: unknown) =>
  mount(component as never, {
    attachTo: document.body,
    global: { stubs },
  })

const seed = (role = "STUDENT") => {
  useAuthStore().setSession({
    user: {
      id: "01930000-0000-7000-8000-000000000101",
      username: "s20230001",
      name: "张三",
      role: role as never,
      student_id: "2202506853",
      avatar_url: "",
    },
    csrf_token: "a".repeat(64),
    must_change_password: false,
  })
}

const CLASS_STATS = classStatistics({
  member_count: 12,
  total_ac: 5230,
  avg_ac: 435.83,
  week_ac: 412,
  active_members: 9,
  members: [],
  daily_series: [],
  teams: [],
})

const CULTURE_ITEM = cultureArticle({
  id: "01930000-0000-7900-8000-000000000001",
  status: "PENDING",
  title: "校队冬季招新题解（待审）",
  summary: "摘要",
  author_id: "01930000-0000-7000-8000-000000000101",
  published_at: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: [],
  created_at: "2026-12-08T08:00:00Z",
  updated_at: "2026-12-08T08:00:00Z",
})

const SUBMISSION = submissionRow({
  id: "01930000-0000-7a00-8000-000000000001",
  user_id: "01930000-0000-7000-8000-000000000101",
  problem_key: "CF2000A",
  problem_name: "一道名字非常非常长的题目：树上的动态规划与虚树优化（加强版）",
  external_submit_id: "sub-1",
  verdict: "WRONG_ANSWER",
  language: "C++20",
  submitted_at: "2026-12-08T12:30:00Z",
  created_at: "2026-12-08T12:30:00Z",
})

describe("P05 训练页 /training", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：战报 + 热力图 + 月度趋势 + 平台维度，竖排四块", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () =>
        json({
          ...HEATMAP,
          days: [
            { date: "2026-11-01", submits: 3, ac: 1 },
            { date: "2026-11-02", submits: 5, ac: 2 },
            { date: "2026-12-01", submits: 7, ac: null },
          ],
        }),
      ),
      http.get("/api/users/:id/statistics/platforms", () => json(PLATFORM_STATS)),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() =>
      expect(
        wrapper.find('[data-testid="training-trend-note"]').attributes("data-total-submits"),
      ).toBe("15"),
    )
    // 四块竖排顺序：战报 → 热力图 → 趋势 → 平台维度
    const blockIds = wrapper
      .findAll(
        '[data-testid="stats-summary"], [data-testid="stats-heatmap"], [data-testid="training-trend"], [data-testid="stats-platforms"]',
      )
      .map((node) => node.attributes("data-testid"))
    expect(blockIds).toEqual([
      "stats-summary",
      "stats-heatmap",
      "training-trend",
      "stats-platforms",
    ])
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="heatmap-aggregate-note"]').exists()).toBe(true),
    )
    const platformCard = wrapper.find('[data-testid="stats-platforms"]')
    expect(platformCard.findAll('[data-testid="data-header"]').map((node) => node.text())).toEqual([
      "平台",
      "绑定",
      "已解决",
      "提交",
      "AC 次数",
    ])
    expect(platformCard.findAll('[data-testid="platform-solved"]').length).toBeGreaterThan(0)
    expect(platformCard.findAll('[data-testid="platform-submits"]').length).toBeGreaterThan(0)
    expect(platformCard.findAll('[data-testid="platform-ac-submits"]').length).toBeGreaterThan(0)
    wrapper.unmount()
  })

  it("0 提交的月份不画柱子：整列高度 0，不做假的最小高度", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () =>
        json({
          ...HEATMAP,
          days: [
            { date: "2026-11-05", submits: 0, ac: null },
            { date: "2026-12-05", submits: 0, ac: null },
          ],
        }),
      ),
      http.get("/api/users/:id/statistics/platforms", () => json(PLATFORM_STATS)),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() =>
      expect(
        wrapper.find('[data-testid="training-trend-note"]').attributes("data-total-submits"),
      ).toBe("0"),
    )
    const bars = wrapper.findAll('[data-testid="training-trend"] .bar')
    expect(bars.length).toBe(2)
    for (const bar of bars) expect(bar.attributes("style")).toContain("height: 0%")
    wrapper.unmount()
  })

  it("有提交的月份仍有可见高度（最小高度只兜 >0 的月份）", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () =>
        json({
          ...HEATMAP,
          days: [
            { date: "2026-11-05", submits: 0, ac: null },
            { date: "2026-12-05", submits: 10, ac: null },
          ],
        }),
      ),
      http.get("/api/users/:id/statistics/platforms", () => json(PLATFORM_STATS)),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() =>
      expect(
        wrapper.find('[data-testid="training-trend-note"]').attributes("data-total-submits"),
      ).toBe("10"),
    )
    const bars = wrapper.findAll('[data-testid="training-trend"] .bar')
    expect(bars[0]!.attributes("style")).toContain("height: 0%")
    const tall = bars[1]!.attributes("style") ?? ""
    expect(tall).not.toContain("height: 0%")
    wrapper.unmount()
  })

  it("错误：统计 500 → ErrorState + 重试（热力图/趋势/平台不受影响）", async () => {
    seed()
    const failureDetail = "统计服务暂时不可用"
    server.use(
      http.get("/api/users/:id/statistics", () => problemResponse(500, "INTERNAL", failureDetail)),
      http.get("/api/users/:id/statistics/heatmap", () => json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => json(PLATFORM_STATS)),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain(failureDetail)
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="training-trend"]').exists()).toBe(true),
    )
    const platformCard = wrapper.get('[data-testid="stats-platforms"]')
    expect(platformCard.findAll('[data-testid="data-row"]')).toHaveLength(
      PLATFORM_STATS.items.length,
    )
    expect(
      platformCard.findAll('[data-testid="platform-solved"]').map((node) => node.text()),
    ).toContain("120")
    wrapper.unmount()
  })

  it("平台空态：点「去绑定 OJ」跳转 OJ 绑定页", async () => {
    seed()
    let platformRequests = 0
    server.use(
      http.get("/api/users/:id/statistics", () => json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => {
        platformRequests += 1
        return json({ items: [] })
      }),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() => expect(platformRequests).toBe(1))
    const platformCard = wrapper.find('[data-testid="stats-platforms"]')
    await vi.waitFor(() =>
      expect(platformCard.find('[data-testid="platform-empty-bind"]').exists()).toBe(true),
    )
    await platformCard.get('[data-testid="platform-empty-bind"]').trigger("click")
    expect(routerState.push).toHaveBeenCalledWith("/me/oj")
    wrapper.unmount()
  })
})

describe("P06 他人主页 /users/:id", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：资料 + 统计 + 班级统计 + 班级链接", async () => {
    seed()
    routerState.params = { id: "01930000-0000-7000-8000-000000000101" }
    server.use(
      http.get("/api/users/:id", () => json(USER_DETAIL)),
      http.get("/api/users/:id/statistics", () => json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => json(HEATMAP)),
      http.get("/api/classes/:id/statistics", () => json(CLASS_STATS)),
    )
    const wrapper = mountPage(UserProfilePage)
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain(USER_DETAIL.name),
    )
    expect(wrapper.text()).toContain("@" + USER_DETAIL.username)
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="user-class-card"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(ADMIN_CLASS.name)
    await vi.waitFor(() => expect(wrapper.text()).toContain(USER_TEAM.name))
    await vi.waitFor(() => expect(wrapper.text()).toContain("435.8"))
    wrapper.unmount()
  })

  it("无权限：403 → NoPermission", async () => {
    seed()
    routerState.params = { id: "01930000-0000-7000-8000-000000000101" }
    server.use(
      http.get("/api/users/:id", () => problemResponse(403, "PERMISSION_DENIED", "无权查看")),
    )
    const wrapper = mountPage(UserProfilePage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    wrapper.unmount()
  })
})

describe("P10 我的提交 /me/submissions", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：列表 + 判题徽章 + 力扣无流水说明", async () => {
    seed()
    server.use(
      http.get("/api/submissions", () =>
        json(
          submissionsPage([SUBMISSION], {
            availability: {
              history_available: true,
              excluded_platforms: ["LEETCODE"],
              reason: null,
            },
          }),
        ),
      ),
    )
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("CF2000A"))
    expect(wrapper.find('[data-testid="submission-verdict"]').text()).toBe("WA")
    const availability = wrapper.get('[data-testid="submissions-availability"]')
    const leetcodeLabel = platformLabelOf("LEETCODE")
    expect(availability.text()).toContain(leetcodeLabel)
    expect(availability.text().trim().length).toBeGreaterThan(leetcodeLabel.length)
    expect(wrapper.find('[data-testid="submissions-end"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="submissions-load-more"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("空态（无任何提交）→ 清空筛选出口；403 → NoPermission", async () => {
    seed()
    server.use(http.get("/api/submissions", () => json(submissionsPage([]))))
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="submissions-empty-action"]').exists()).toBe(true),
    )
    wrapper.unmount()

    server.use(
      http.get("/api/submissions", () => problemResponse(403, "PERMISSION_DENIED", "无权查看")),
    )
    const forbidden = mountPage(MySubmissionsPage)
    await vi.waitFor(() =>
      expect(forbidden.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    forbidden.unmount()
  })

  it("学生：提交页可直接导出，弹窗默认本人并带入当前平台筛选", async () => {
    seed()
    let calls = 0
    server.use(
      http.get("/api/submissions", () => {
        calls += 1
        return json(submissionsPage([]))
      }),
    )
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(calls).toBe(1))
    await flushPromises()
    expect(wrapper.find('[data-testid="submissions-export"]').exists()).toBe(true)

    await wrapper.find('[data-testid="submissions-platform"]').setValue("LUOGU")
    await vi.waitFor(() => expect(calls).toBe(2))
    await flushPromises()
    await wrapper.find('[data-testid="submissions-export"]').trigger("click")
    await vi.waitFor(() =>
      expect(document.querySelector('[data-testid="export-target-type"]')).toBeTruthy(),
    )

    const target = document.querySelector('[data-testid="export-target-type"]') as HTMLSelectElement
    expect(target.value).toBe("USER")
    const luogu = document.querySelector(
      'input[type="checkbox"][value="LUOGU"]',
    ) as HTMLInputElement
    expect(luogu?.checked).toBe(true)
    wrapper.unmount()
  })

  it("教师：提交页不显示导出按钮（教师无 OJ 流水，本人导出会 403）", async () => {
    seed("TEACHER")
    let calls = 0
    server.use(
      http.get("/api/submissions", () => {
        calls += 1
        return json(submissionsPage([]))
      }),
    )
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(calls).toBe(1))
    await flushPromises()
    expect(wrapper.find('[data-testid="submissions-export"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("P30 班级总览（并入公开排行榜 /rank?tab=classes）", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    routerState.query = { tab: "classes" }
    routerState.routeName = "Rank"
    routerState.routePath = "/rank"
  })

  it("学生可见：班级列表 + 班级统计 + 班内榜", async () => {
    seed("STUDENT")
    server.use(
      http.get("/api/users/:id", () =>
        json(userDetail({ admin_class: null, elective_class: null })),
      ),
      http.get("/api/teams", () => json(teamsPage([]))),
      http.get("/api/classes", () => json(pageOf([ADMIN_CLASS], "/api/classes"))),
      http.get("/api/classes/:id/statistics", () => json(CLASS_STATS)),
      http.get("/api/rankings", () =>
        json({
          items: [],
          scope: "CLASS",
          period: "CAREER",
          generated_at: "2026-12-09T01:30:00Z",
          expires_at: "2026-12-09T02:30:00Z",
          ...pageLinks("/api/rankings", { last: "/api/rankings" }),
        }),
      ),
    )
    const wrapper = mountPage(RankPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(ADMIN_CLASS.name))
    expect(wrapper.find('[data-testid="rank-tab-classes"]').attributes("aria-selected")).toBe(
      "true",
    )
    expect(wrapper.find('[data-testid="coach-class-list"]').exists()).toBe(true)
    await vi.waitFor(() => expect(wrapper.text()).toContain("435.8"))
    expect(wrapper.find('[data-testid="coach-class-ranking"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("班级列表 403：班级总览局部 NoPermission，排行榜主榜仍可用", async () => {
    seed()
    server.use(
      http.get("/api/users/:id", () =>
        json(userDetail({ admin_class: null, elective_class: null })),
      ),
      http.get("/api/teams", () => json(teamsPage([]))),
      http.get("/api/rankings", () =>
        json({
          items: [],
          scope: "GLOBAL",
          period: "CAREER",
          generated_at: "2026-12-09T01:30:00Z",
          expires_at: "2026-12-09T02:30:00Z",
          ...pageLinks("/api/rankings", { last: "/api/rankings" }),
        }),
      ),
      http.get("/api/classes", () => problemResponse(403, "PERMISSION_DENIED", "非 staff")),
    )
    const wrapper = mountPage(RankPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="coach-class-list"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("A01 后台首页 /dashboard", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：文化待审数 + 失败导入数", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/culture/articles", () =>
        json(pageOf([CULTURE_ITEM, CULTURE_ITEM], "/api/culture/articles")),
      ),
      http.get("/api/roster-imports", () =>
        json(pageOf([ROSTER_IMPORT_FAILED], "/api/roster-imports")),
      ),
    )
    const wrapper = mountPage(AdminHomePage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="admin-home-pending-count"]').text()).toBe("2"),
    )
    expect(wrapper.find('[data-testid="admin-home-failed-count"]').text()).toBe("1")
    wrapper.unmount()
  })

  it("快捷入口合并为「用户与名单」；失败导入直达导入页签并保留 FAILED 筛选", async () => {
    seed("ADMIN")
    routerState.push.mockClear()
    server.use(
      http.get("/api/culture/articles", () => json(pageOf([], "/api/culture/articles"))),
      http.get("/api/roster-imports", () => json(pageOf([], "/api/roster-imports"))),
    )
    const wrapper = mountPage(AdminHomePage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="admin-home-pending-count"]').exists()).toBe(true),
    )
    const shortcuts = wrapper.get('[data-testid="admin-home-shortcuts"]')
    expect(shortcuts.findAll("button")).toHaveLength(9)
    for (const testId of [
      "admin-home-report-week",
      "admin-home-report-month",
      "admin-home-users-roster-link",
    ]) {
      expect(shortcuts.find(`[data-testid="${testId}"]`).exists()).toBe(true)
    }
    expect(shortcuts.text()).not.toContain("用户管理")
    expect(shortcuts.text()).not.toContain("名单导入")
    await wrapper.get('[data-testid="admin-home-report-week"]').trigger("click")
    expect(routerState.push).toHaveBeenLastCalledWith({
      path: "/content/reports",
      query: { period: "WEEK" },
    })
    await wrapper.get('[data-testid="admin-home-report-month"]').trigger("click")
    expect(routerState.push).toHaveBeenLastCalledWith({
      path: "/content/reports",
      query: { period: "MONTH" },
    })
    await wrapper.get('[data-testid="admin-home-users-roster-link"]').trigger("click")
    expect(routerState.push).toHaveBeenLastCalledWith("/dashboard/users-roster")
    await wrapper.get('[data-testid="admin-home-failed-link"]').trigger("click")
    expect(routerState.push).toHaveBeenLastCalledWith({
      path: "/dashboard/users-roster",
      query: { tab: "import", status: "FAILED" },
    })
    wrapper.unmount()
  })

  it("无权限：任一接口 403 → NoPermission", async () => {
    seed()
    server.use(
      http.get("/api/culture/articles", () =>
        problemResponse(403, "PERMISSION_DENIED", "非管理员"),
      ),
      http.get("/api/roster-imports", () => json(pageOf([], "/api/roster-imports"))),
    )
    const wrapper = mountPage(AdminHomePage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    wrapper.unmount()
  })
})

describe("A11 运维与系统 /dashboard/system", () => {
  beforeEach(() => setActivePinia(createPinia()))

  const HEALTH_LOG_PAGE = emptyPage("/api/operation-logs")

  it("健康接口 200 正常态：显示版本与数据库 / 迁移 / 队列三类状态", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/admin/system/health", () => json(ADMIN_HEALTH)),
      http.get("/api/operation-logs", () => json(HEALTH_LOG_PAGE)),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-status"]').attributes("data-state")).toBe(
        "ok",
      ),
    )
    expect(wrapper.find('[data-testid="system-health-version"]').text()).toContain("v0.4.0")
    expect(wrapper.find('[data-testid="system-health-db"]').attributes("data-db")).toBe("ok")
    const migration = wrapper.find('[data-testid="system-health-migration"]')
    expect(migration.attributes("data-ready")).toBe("true")
    expect(migration.text()).toContain(String(ADMIN_HEALTH.migration.version))
    expect(wrapper.find('[data-testid="system-health-river"]').text()).toContain("3")
    // 日志/配置分区照常可用
    expect(wrapper.find('[data-testid="system-tab-logs"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="system-tab-config"]').exists()).toBe(true)
    // 响应没有 sources 时不渲染数据源新鲜度区
    expect(wrapper.find('[data-testid="system-health-sources"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("健康接口带 sources：显示平台名、状态、最近上游数据时间、连续空窗与最近异常", async () => {
    seed("ADMIN")
    const upstreamError = "上游数据源已停更。"
    const platformNames = ["CODEFORCES", "ATCODER", "LUOGU"].map(platformLabelOf)
    server.use(
      http.get("/api/admin/system/health", () =>
        json(
          adminHealth({
            status: "degraded",
            sources: [
              healthSource("CODEFORCES", {
                last_upstream_at: "2026-12-08T02:15:00Z",
                checked_at: "2026-12-08T02:20:00Z",
              }),
              healthSource("ATCODER", {
                checked_at: "2026-12-08T02:20:00Z",
                consecutive_empty: 3,
                last_error: upstreamError,
              }),
              healthSource("LUOGU"),
            ],
          }),
        ),
      ),
      http.get("/api/operation-logs", () => json(HEALTH_LOG_PAGE)),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-sources"]').exists()).toBe(true),
    )
    const sources = wrapper.findAll('[data-testid="system-health-source"]')
    expect(sources).toHaveLength(3)
    expect(sources.map((source) => source.attributes("data-platform"))).toEqual([
      "CODEFORCES",
      "ATCODER",
      "LUOGU",
    ])
    expect(
      sources.map((source) => source.get('[data-testid="source-name"]').text().trim()),
    ).toEqual(platformNames)
    expect(
      sources.map((source) =>
        source.get('[data-testid="source-status"]').attributes("data-status"),
      ),
    ).toEqual(["ok", "stale", "unknown"])
    const statusTexts = sources.map((source) =>
      source.get('[data-testid="source-status"]').text().trim(),
    )
    expect(statusTexts.every((text) => text.length > 0)).toBe(true)
    expect(new Set(statusTexts).size).toBe(3)
    expect(sources[0]!.get('[data-testid="source-last-upstream"]').text().trim()).toBe(
      "2026-12-08 10:15",
    )
    expect(sources[1]!.get('[data-testid="source-consecutive-empty"]').text()).toMatch(/\b3\b/)
    expect(sources[1]!.get('[data-testid="source-last-error"]').text()).toBe(upstreamError)
    // 服务状态仍是降级，不因只读展示吞掉整体状态
    expect(wrapper.find('[data-testid="system-health-status"]').attributes("data-state")).toBe(
      "degraded",
    )
    wrapper.unmount()
  })

  it("健康接口 200 降级态：db 不可用 / 迁移未到位 → 显示降级，但仍能看到版本与三类状态", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/admin/system/health", () =>
        json(
          adminHealth({
            status: "degraded",
            db: "down",
            migration: { version: 20261201000000, ok: false },
            river: { queued: 12 },
          }),
        ),
      ),
      http.get("/api/operation-logs", () => json(HEALTH_LOG_PAGE)),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-status"]').attributes("data-state")).toBe(
        "degraded",
      ),
    )
    // 降级原因具体到哪一条依赖，不笼统写「服务降级」
    const note = wrapper.find('[data-testid="system-health-note"]')
    expect(note.exists()).toBe(true)
    expect(note.text().trim().length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="system-health-version"]').text()).toContain("v0.4.0")
    expect(wrapper.find('[data-testid="system-health-db"]').attributes("data-db")).toBe("down")
    expect(wrapper.find('[data-testid="system-health-migration"]').attributes("data-ready")).toBe(
      "false",
    )
    expect(wrapper.find('[data-testid="system-health-river"]').text()).toContain("12")
    wrapper.unmount()
  })

  it("健康接口 403：状态卡写「当前账号无权查看服务状态」，不假装正常", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/admin/system/health", () =>
        problemResponse(403, "PERMISSION_DENIED", "无权执行该操作。"),
      ),
      http.get("/api/operation-logs", () => json(HEALTH_LOG_PAGE)),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-status"]').attributes("data-state")).toBe(
        "forbidden",
      ),
    )
    expect(wrapper.find('[data-testid="system-health-note"]').text().trim().length).toBeGreaterThan(
      0,
    )
    wrapper.unmount()
  })

  it("健康接口不可达（网络失败）：显示不可达，不冒充正常也不冒充异常", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/admin/system/health", () => networkError()),
      http.get("/api/operation-logs", () => json(HEALTH_LOG_PAGE)),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-status"]').attributes("data-state")).toBe(
        "unreachable",
      ),
    )
    expect(wrapper.find('[data-testid="system-health-note"]').text().trim().length).toBeGreaterThan(
      0,
    )
    wrapper.unmount()
  })
})

describe("A08 后台文化审核 / A10 后台公告", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("A08 复用审核台（P26），渲染待审列表", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/culture/articles", () =>
        json(pageOf([CULTURE_ITEM], "/api/culture/articles")),
      ),
    )
    const wrapper = mountPage(AdminCulturePage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(CULTURE_ITEM.title))
    expect(wrapper.find('[data-testid="review-list"]').exists()).toBe(true)
    await flushPromises()
    wrapper.unmount()
  })

  it("A10 公告管理：渲染公告与 staff 动作", async () => {
    seed("ADMIN")
    const bulletin = {
      id: "01930000-0000-7b00-8000-000000000001",
      title: "关于冬季训练的公告",
      is_pinned: true,
      author_id: "01930000-0000-7000-8000-000000000102",
      author_name: "系统管理员",
      created_at: "2026-12-08T08:00:00Z",
      updated_at: "2026-12-08T08:00:00Z",
    }
    server.use(http.get("/api/bulletins", () => json(pageOf([bulletin], "/api/bulletins"))))
    const wrapper = mountPage(AdminBulletinsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(bulletin.title))
    expect(wrapper.find('[data-testid="bulletin-new"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
