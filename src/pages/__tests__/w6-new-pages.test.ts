/**
 * W6-01 新增页面的五态与关键口径（训练 / 他人主页 / 我的提交 / 收藏 / 插件说明 /
 * 全组状态 / 后台首页 / 运维系统 / 后台文化 / 后台公告）。
 *
 * 每个页面至少覆盖：成功渲染 + 错误或空态 +（可触发的）无权限；长文本由组件 LongText 承担。
 * MSW onUnhandledRequest=error，所以每个用例只 mock 该页真正会发的请求。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { mount, flushPromises } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import {
  problemResponse,
  USER_DETAIL,
  USER_TEAM,
  USER_STATISTICS,
  HEATMAP,
  PLATFORM_STATS,
} from "@/test/msw/handlers"
import { useAuthStore } from "@/shared/stores/auth"

const routerState = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: {} as Record<string, string>,
  query: {} as Record<string, string>,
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
    useRoute: () => ({ params: routerState.params, query: routerState.query }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

import TrainingPage from "@/pages/training/TrainingPage.vue"
import UserProfilePage from "@/pages/user-profile/UserProfilePage.vue"
import MySubmissionsPage from "@/pages/me/submissions/MySubmissionsPage.vue"
import UserscriptHelpPage from "@/pages/userscript-help/UserscriptHelpPage.vue"
import CoachOverviewPage from "@/pages/coach-overview/CoachOverviewPage.vue"
import AdminHomePage from "@/pages/admin/home/AdminHomePage.vue"
import AdminSystemPage from "@/pages/admin/system/AdminSystemPage.vue"
import AdminCulturePage from "@/pages/admin/culture/AdminCulturePage.vue"
import AdminBulletinsPage from "@/pages/admin/bulletins/AdminBulletinsPage.vue"
import { ROSTER_IMPORT_FAILED } from "@/test/msw/handlers"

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

const PAGE_LINKS = (path: string) => ({
  self: path,
  first: path,
  prev: null,
  next: null,
  last: path,
})

const CLASS = {
  id: "01930000-0000-7000-8000-000000000301",
  type: "ADMIN",
  name: "2202 班",
  college: "信息管理学院",
  major: "计算机科学与技术",
  status: "ACTIVE",
  member_count: 2,
  created_at: "2026-12-08T08:00:00Z",
  updated_at: "2026-12-08T08:00:00Z",
}

const CLASS_STATS = {
  class_id: CLASS.id,
  class_name: CLASS.name,
  member_count: 12,
  total_ac: 5230,
  avg_ac: 435.83,
  week_ac: 412,
  active_members: 9,
  members: [],
  daily_series: [],
  teams: [],
  availability: {
    submit_history_available: true,
    ac_detail_available: false,
    excluded_platforms: ["LEETCODE"],
  },
}

const CULTURE_ITEM = {
  id: "01930000-0000-7900-8000-000000000001",
  category: "NOTE",
  status: "PENDING",
  title: "校队冬季招新题解（待审）",
  summary: "摘要",
  cover_asset_id: null,
  author_id: "01930000-0000-7000-8000-000000000101",
  author_name: "张三",
  pinned: false,
  published_at: null,
  reject_reason: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: [],
  created_at: "2026-12-08T08:00:00Z",
  updated_at: "2026-12-08T08:00:00Z",
}

const SUBMISSION = {
  id: "01930000-0000-7a00-8000-000000000001",
  user_id: "01930000-0000-7000-8000-000000000101",
  platform: "CODEFORCES",
  problem_key: "CF2000A",
  problem_name: "一道名字非常非常长的题目：树上的动态规划与虚树优化（加强版）",
  external_submit_id: "sub-1",
  verdict: "WRONG_ANSWER",
  language: "C++20",
  submitted_at: "2026-12-08T12:30:00Z",
  created_at: "2026-12-08T12:30:00Z",
}

describe("P05 训练页 /training", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：战报 + 热力图 + 月度趋势 + 平台维度，竖排四块", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () =>
        HttpResponse.json({
          ...HEATMAP,
          days: [
            { date: "2026-11-01", submits: 3, ac: 1 },
            { date: "2026-11-02", submits: 5, ac: 2 },
            { date: "2026-12-01", submits: 7, ac: null },
          ],
        }),
      ),
      http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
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
    await vi.waitFor(() => expect(wrapper.text()).toContain("仅汇总"))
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

  it("错误：统计 500 → ErrorState + 重试（热力图/趋势/平台不受影响）", async () => {
    seed()
    server.use(
      http.get("/api/users/:id/statistics", () =>
        problemResponse(500, "INTERNAL", "统计服务暂时不可用"),
      ),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => HttpResponse.json(PLATFORM_STATS)),
    )
    const wrapper = mountPage(TrainingPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("统计服务暂时不可用"))
    expect(wrapper.find('[data-testid="error-retry"]').exists()).toBe(true)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="training-trend"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="stats-platforms"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("力扣")
    wrapper.unmount()
  })

  it("平台空态：点「去绑定 OJ」跳转 OJ 绑定页", async () => {
    seed()
    let platformRequests = 0
    server.use(
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/users/:id/statistics/platforms", () => {
        platformRequests += 1
        return HttpResponse.json({ items: [] })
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
      http.get("/api/users/:id", () => HttpResponse.json(USER_DETAIL)),
      http.get("/api/users/:id/statistics", () => HttpResponse.json(USER_STATISTICS)),
      http.get("/api/users/:id/statistics/heatmap", () => HttpResponse.json(HEATMAP)),
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
    )
    const wrapper = mountPage(UserProfilePage)
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="crumb-current"]').text()).toContain("张三"),
    )
    expect(wrapper.text()).not.toContain("@s20230001")
    expect(wrapper.find('[data-testid="user-profile-card"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="user-class-card"]').exists()).toBe(true)
    expect(wrapper.text()).toContain(CLASS.name)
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
        HttpResponse.json({
          items: [SUBMISSION],
          availability: {
            history_available: true,
            excluded_platforms: ["LEETCODE"],
            reason: null,
          },
          ...PAGE_LINKS("/api/submissions"),
        }),
      ),
    )
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("CF2000A"))
    expect(wrapper.find('[data-testid="submission-verdict"]').text()).toBe("WA")
    expect(wrapper.text()).toContain("力扣没有提交流水")
    expect(wrapper.text()).toContain("已经到底了")
    wrapper.unmount()
  })

  it("空态（无任何提交）→ 清空筛选出口；403 → NoPermission", async () => {
    seed()
    server.use(
      http.get("/api/submissions", () =>
        HttpResponse.json({
          items: [],
          availability: { history_available: true, excluded_platforms: [], reason: null },
          ...PAGE_LINKS("/api/submissions"),
        }),
      ),
    )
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
        return HttpResponse.json({
          items: [],
          availability: { history_available: true, excluded_platforms: [], reason: null },
          ...PAGE_LINKS("/api/submissions"),
        })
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
        return HttpResponse.json({
          items: [],
          availability: { history_available: true, excluded_platforms: [], reason: null },
          ...PAGE_LINKS("/api/submissions"),
        })
      }),
    )
    const wrapper = mountPage(MySubmissionsPage)
    await vi.waitFor(() => expect(calls).toBe(1))
    await flushPromises()
    expect(wrapper.find('[data-testid="submissions-export"]').exists()).toBe(false)
    wrapper.unmount()
  })
})

describe("P09 插件安装说明 /userscript", () => {
  it("三步照着做：装扩展 → 装脚本 → 去 OJ 授权并同步", () => {
    const wrapper = mountPage(UserscriptHelpPage)
    const text = wrapper.text()
    expect(wrapper.find('[data-testid="userscript-steps"]').exists()).toBe(true)
    expect(text).toContain("洛谷")
    expect(text).toContain("QOJ")
    expect(wrapper.find('[data-testid="userscript-step-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="userscript-step-2"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="userscript-step-3"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="userscript-trust"]').exists()).toBe(true)

    const chrome = wrapper.find('[data-testid="userscript-chrome-link"]')
    expect(chrome.attributes("href")).toContain("chromewebstore.google.com")
    expect(chrome.attributes("href")).toContain("dhdgffkkebhmkfjojejmpbldmpobfkfo")
    expect(chrome.attributes("target")).toBe("_blank")
    expect(chrome.attributes("rel")).toContain("noopener")
    const edge = wrapper.find('[data-testid="userscript-edge-link"]')
    expect(edge.attributes("href")).toContain("microsoftedge.microsoft.com")
    expect(edge.attributes("href")).toContain("iikmkjmpaadaobahmlepeloendndfphd")

    // 版本号/协议/域名/状态码等禁用词已并入 student-copy 门禁（全站学生可见文案），这里不再重复。
    wrapper.unmount()
  })

  it("第 3 步按真实点击顺序写清四个动作：胶囊 → 连接 → 授权页选平台发起 → 自动同步", () => {
    const wrapper = mountPage(UserscriptHelpPage)
    const step3 = wrapper.find('[data-testid="userscript-step-3"]').text()

    // 锁的是交互顺序（用的都是面板/授权页上的真实按钮名），不锁排版：
    // 右侧先出现「JUFE 同步」胶囊 → 点开面板「连接 JUFE Algo」→ 授权页确认平台并点「发起授权」→ 自动开始同步。
    const keywords = ["JUFE 同步", "连接 JUFE Algo", "平台", "发起授权", "自动开始同步"]
    const positions = keywords.map((keyword) => step3.indexOf(keyword))
    expect(positions.every((index) => index >= 0)).toBe(true)
    expect([...positions].sort((left, right) => left - right)).toEqual(positions)

    // 授权成功后脚本自己会开始同步，再让人补点「开始同步」会把人带偏。
    expect(step3).not.toContain("再点")
    wrapper.unmount()
  })

  it("只留一条可点路径：扩展商店之外没有备用安装链接，也没有绑定页入口", () => {
    const wrapper = mountPage(UserscriptHelpPage)
    const hrefs = wrapper.findAll("a").map((anchor) => anchor.attributes("href") ?? "")

    // 点得动的地方只有第 1 步的两个商店链接；其余入口（备用安装链接、/me/oj）会把人带偏。
    expect(hrefs).toHaveLength(2)
    expect(
      hrefs.every((href) => /chromewebstore\.google\.com|microsoftedge\.microsoft\.com/.test(href)),
    ).toBe(true)

    wrapper.unmount()
  })

  it("大按钮直接打开脚本安装地址（Tampermonkey 接管安装）", async () => {
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    const wrapper = mountPage(UserscriptHelpPage)

    await wrapper.find('[data-testid="userscript-install"]').trigger("click")

    // AppButton 在测试里是 stub：点击既走 $attrs 透传又 $emit，会触发两次；
    // 生产组件只透传一次。这里只要求每次点击打开的地址都是脚本安装地址。
    expect(clickSpy).toHaveBeenCalled()
    for (const anchor of clickSpy.mock.instances) {
      expect((anchor as unknown as HTMLAnchorElement).href).toContain(
        "/userscript/jufe-algo-sync.user.js",
      )
    }

    wrapper.unmount()
  })

  it("折叠区答授权失败：重新连接 / 重装脚本 / 稍后再试", async () => {
    const wrapper = mountPage(UserscriptHelpPage)
    const toggle = wrapper.find('[data-testid="userscript-faq-toggle"]')

    expect(toggle.attributes("aria-expanded")).toBe("false")

    await toggle.trigger("click")
    expect(toggle.attributes("aria-expanded")).toBe("true")

    expect(wrapper.find('[data-testid="userscript-faq"]').exists()).toBe(true)
    wrapper.unmount()
  })
})

describe("P30 全组状态 /coach/overview", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：班级列表 + 班级统计 + 班内榜", async () => {
    seed("TEACHER")
    server.use(
      http.get("/api/classes", () =>
        HttpResponse.json({ items: [CLASS], ...PAGE_LINKS("/api/classes") }),
      ),
      http.get("/api/classes/:id/statistics", () => HttpResponse.json(CLASS_STATS)),
      http.get("/api/rankings", () =>
        HttpResponse.json({
          items: [],
          scope: "CLASS",
          period: "CAREER",
          generated_at: "2026-12-09T01:30:00Z",
          expires_at: "2026-12-09T02:30:00Z",
          ...PAGE_LINKS("/api/rankings"),
        }),
      ),
    )
    const wrapper = mountPage(CoachOverviewPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain("2202 班"))
    expect(wrapper.find('[data-testid="coach-class-list"]').exists()).toBe(true)
    await vi.waitFor(() => expect(wrapper.text()).toContain("435.8"))
    expect(wrapper.find('[data-testid="coach-class-ranking"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("无权限：班级列表 403 → NoPermission", async () => {
    seed()
    server.use(
      http.get("/api/classes", () => problemResponse(403, "PERMISSION_DENIED", "非 staff")),
    )
    const wrapper = mountPage(CoachOverviewPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    wrapper.unmount()
  })
})

describe("A01 后台首页 /dashboard", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("成功：文化待审数 + 失败导入数", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/culture/articles", () =>
        HttpResponse.json({
          items: [CULTURE_ITEM, CULTURE_ITEM],
          ...PAGE_LINKS("/api/culture/articles"),
        }),
      ),
      http.get("/api/roster-imports", () =>
        HttpResponse.json({
          items: [ROSTER_IMPORT_FAILED],
          ...PAGE_LINKS("/api/roster-imports"),
        }),
      ),
    )
    const wrapper = mountPage(AdminHomePage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="admin-home-pending-count"]').text()).toBe("2"),
    )
    expect(wrapper.find('[data-testid="admin-home-failed-count"]').text()).toBe("1")
    wrapper.unmount()
  })

  it("无权限：任一接口 403 → NoPermission", async () => {
    seed()
    server.use(
      http.get("/api/culture/articles", () =>
        problemResponse(403, "PERMISSION_DENIED", "非管理员"),
      ),
      http.get("/api/roster-imports", () =>
        HttpResponse.json({ items: [], ...PAGE_LINKS("/api/roster-imports") }),
      ),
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

  it("探活成功：/healthz JSON → 正常；操作日志分区可渲染", async () => {
    seed("ADMIN")
    server.use(
      http.get("/healthz", () =>
        HttpResponse.json({ status: "ok", checks: { db: "ok", migration: "ok", river: 0 } }),
      ),
      http.get("/api/operation-logs", () =>
        HttpResponse.json({ items: [], ...PAGE_LINKS("/api/operation-logs") }),
      ),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-status"]').text()).toBe("正常"),
    )
    expect(wrapper.find('[data-testid="system-tab-logs"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="system-tab-config"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("探活降级：拿到 HTML（SPA 兜底）→ 提示网关未暴露，不假装正常", async () => {
    seed("ADMIN")
    server.use(
      http.get("/healthz", () => HttpResponse.html("<!doctype html><html><body>spa</body></html>")),
      http.get("/api/operation-logs", () =>
        HttpResponse.json({ items: [], ...PAGE_LINKS("/api/operation-logs") }),
      ),
    )
    const wrapper = mountPage(AdminSystemPage)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="system-health-note"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="system-health-status"]').text()).not.toBe("正常")
    wrapper.unmount()
  })
})

describe("A08 后台文化审核 / A10 后台公告", () => {
  beforeEach(() => setActivePinia(createPinia()))

  it("A08 复用审核台（P26），渲染待审列表", async () => {
    seed("ADMIN")
    server.use(
      http.get("/api/culture/articles", () =>
        HttpResponse.json({ items: [CULTURE_ITEM], ...PAGE_LINKS("/api/culture/articles") }),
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
    server.use(
      http.get("/api/bulletins", () =>
        HttpResponse.json({ items: [bulletin], ...PAGE_LINKS("/api/bulletins") }),
      ),
    )
    const wrapper = mountPage(AdminBulletinsPage)
    await vi.waitFor(() => expect(wrapper.text()).toContain(bulletin.title))
    expect(wrapper.find('[data-testid="bulletin-new"]').exists()).toBe(true)
    wrapper.unmount()
  })
})
