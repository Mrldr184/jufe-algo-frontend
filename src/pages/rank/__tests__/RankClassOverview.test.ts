/**
 * 排行榜「班级总览」页签（公开只读，原全组状态并入）：懒加载、深链、切班竞态、刷新与导出权限。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { nextTick, reactive } from "vue"
import { mount } from "@vue/test-utils"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import RankPage from "@/pages/rank/RankPage.vue"
import { CLASS_STATS, USER_DETAIL, problemResponse, rankingsPage } from "@/test/msw/handlers"
import { teamsPage } from "@/test/msw/teamHandlers"
import { useAuthStore } from "@/shared/stores/auth"

interface MockRoute {
  name: string
  path: string
  query: Record<string, unknown>
}

const routerMock = vi.hoisted(() => ({
  route: null as MockRoute | null,
  replace: vi.fn(),
  push: vi.fn(),
}))

vi.mock("vue-router", async (importOriginal) => {
  const actual = await importOriginal<typeof import("vue-router")>()
  return {
    ...actual,
    useRoute: () => routerMock.route,
    useRouter: () => ({ replace: routerMock.replace, push: routerMock.push }),
    RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
  }
})

const mountPage = () =>
  mount(RankPage, {
    attachTo: document.body,
    global: {
      stubs: {
        "font-awesome-icon": true,
        AppButton: {
          emits: ["click"],
          template: "<button @click=\"$emit('click')\"><slot /></button>",
        },
        RouterLink: { props: ["to"], template: '<a :href="String(to)"><slot /></a>' },
      },
    },
  })

const CLASS_A = {
  id: "cls-a",
  type: "ADMIN",
  name: "计算机 2401 班",
  college: "",
  major: "",
  status: "ACTIVE",
  member_count: 2,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
}
const CLASS_B = {
  id: "cls-b",
  type: "ELECTIVE",
  name: "算法选班 2402 班",
  college: "",
  major: "",
  status: "ACTIVE",
  member_count: 5,
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
}

const classesPageOf = (items: unknown[]) => ({
  items,
  self: "/api/classes?limit=100&status=ACTIVE",
  first: "/api/classes?limit=100&status=ACTIVE",
  prev: null,
  next: null,
  last: "",
})

const statsOf = (id: string, avg: number, memberCount: number) => ({
  ...CLASS_STATS,
  class_id: id,
  class_name: id === CLASS_A.id ? CLASS_A.name : CLASS_B.name,
  member_count: memberCount,
  avg_ac: avg,
})

const seed = (role: "STUDENT" | "TEACHER" = "STUDENT"): void => {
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

interface RequestLog {
  classes: number
  stats: string[]
  globalRanks: URLSearchParams[]
  classRanks: URLSearchParams[]
}

const newLog = (): RequestLog => ({ classes: 0, stats: [], globalRanks: [], classRanks: [] })

type Resolver = () => Response | Promise<Response>
interface Options {
  classes?: Resolver
  stats?: (id: string) => Response | Promise<Response>
}

const installBase = (log: RequestLog, options: Options = {}): void => {
  server.use(
    http.get("/api/users/:id", () =>
      HttpResponse.json({ ...USER_DETAIL, admin_class: null, elective_class: null }),
    ),
    http.get("/api/teams", () => HttpResponse.json(teamsPage([]))),
    http.get("/api/classes", () => {
      log.classes += 1
      return options.classes
        ? options.classes()
        : HttpResponse.json(classesPageOf([CLASS_A, CLASS_B]))
    }),
    http.get("/api/classes/:id/statistics", ({ params }) => {
      const id = String(params.id)
      log.stats.push(id)
      if (options.stats) return options.stats(id)
      return HttpResponse.json(
        statsOf(id, id === CLASS_A.id ? 11.1 : 22.2, id === CLASS_A.id ? 2 : 5),
      )
    }),
    http.get("/api/rankings", ({ request }) => {
      const params = new URL(request.url).searchParams
      if (params.get("scope") === "CLASS") log.classRanks.push(params)
      else log.globalRanks.push(params)
      return HttpResponse.json(rankingsPage(false))
    }),
  )
}

const statsCardText = (wrapper: ReturnType<typeof mountPage>): string =>
  wrapper.get('[data-testid="coach-class-stats"]').text()

const clickClass = async (wrapper: ReturnType<typeof mountPage>, id: string): Promise<void> => {
  await wrapper.get('[data-testid="coach-class-' + id + '"]').trigger("click")
}

const lastReplacedQuery = (): Record<string, unknown> => {
  const call = routerMock.replace.mock.calls.at(-1)?.[0] as
    { query?: Record<string, unknown> } | undefined
  return call?.query ?? {}
}

describe("排行榜 · 班级总览页签（公开只读）", () => {
  let log: RequestLog

  beforeEach(() => {
    setActivePinia(createPinia())
    seed()
    log = newLog()
    routerMock.route = reactive<MockRoute>({ name: "Rank", path: "/rank", query: {} })
    routerMock.replace.mockReset()
    routerMock.replace.mockImplementation(async (to: { query?: Record<string, unknown> }) => {
      if (to?.query) routerMock.route!.query = { ...to.query }
    })
  })

  it("默认排行榜不请求班级接口；切到班级总览才加载列表/统计/班内榜，切走再切回不重复请求", async () => {
    installBase(log)
    const wrapper = mountPage()
    await vi.waitFor(() => expect(log.globalRanks.length).toBeGreaterThan(0))
    await vi.waitFor(() => expect(wrapper.text()).toContain("张三"))
    expect(log.classes).toBe(0)
    expect(log.stats).toEqual([])
    expect(log.classRanks).toEqual([])
    expect(wrapper.get('[data-testid="rank-tab-ranking"]').attributes("aria-selected")).toBe("true")

    await wrapper.get('[data-testid="rank-tab-classes"]').trigger("click")
    await vi.waitFor(() => expect(log.classes).toBe(1))
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id]))
    await vi.waitFor(() => expect(log.classRanks).toHaveLength(1))
    const firstClassRank = log.classRanks[0]!
    expect(firstClassRank.get("scope")).toBe("CLASS")
    expect(firstClassRank.get("scope_id")).toBe(CLASS_A.id)
    expect(firstClassRank.get("period")).toBe("CAREER")
    expect(wrapper.get('[data-testid="rank-tab-classes"]').attributes("aria-selected")).toBe("true")
    // 班内榜复用 RankingTable：每行姓名/头像入口进入该成员个人主页。
    const classRankLinks = wrapper
      .get('[data-testid="coach-class-ranking"]')
      .findAll('a[href^="/users/"]')
    expect(classRankLinks.length).toBeGreaterThan(0)
    expect(classRankLinks[0]!.attributes("aria-label")).toContain("的主页")
    await vi.waitFor(() => expect(wrapper.text()).toContain("11.1"))
    expect(wrapper.text()).toContain(CLASS_A.name)

    await clickClass(wrapper, CLASS_B.id)
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id, CLASS_B.id]))
    await vi.waitFor(() => expect(wrapper.text()).toContain("22.2"))
    expect(log.classes).toBe(1)
    expect(
      wrapper.get('[data-testid="coach-class-' + CLASS_B.id + '"]').attributes("aria-pressed"),
    ).toBe("true")
    expect(
      wrapper.get('[data-testid="coach-class-' + CLASS_A.id + '"]').attributes("aria-pressed"),
    ).toBe("false")
    expect(log.classRanks.at(-1)?.get("scope_id")).toBe(CLASS_B.id)
    expect(lastReplacedQuery()).toMatchObject({ tab: "classes", class: CLASS_B.id })

    const statsCount = log.stats.length
    const classesCount = log.classes
    const classRankCount = log.classRanks.length
    await wrapper.get('[data-testid="rank-tab-ranking"]').trigger("click")
    await nextTick()
    expect(wrapper.get('[data-testid="rank-tab-ranking"]').attributes("aria-selected")).toBe("true")
    expect(wrapper.find('[data-testid="layout-card"]').exists()).toBe(true)
    expect(log.stats).toHaveLength(statsCount)
    expect(log.classes).toBe(classesCount)
    expect(log.classRanks).toHaveLength(classRankCount)
    expect(lastReplacedQuery()).not.toHaveProperty("tab")
    expect(lastReplacedQuery()).not.toHaveProperty("class")

    // 切回班级总览：保留已选 B，不重取列表/统计/榜，URL 带回 tab+class
    await wrapper.get('[data-testid="rank-tab-classes"]').trigger("click")
    await nextTick()
    expect(
      wrapper.get('[data-testid="coach-class-' + CLASS_B.id + '"]').attributes("aria-pressed"),
    ).toBe("true")
    expect(log.stats).toHaveLength(statsCount)
    expect(log.classes).toBe(classesCount)
    expect(log.classRanks).toHaveLength(classRankCount)
    expect(lastReplacedQuery()).toMatchObject({ tab: "classes", class: CLASS_B.id })
    wrapper.unmount()
  })

  it("直达 ?tab=classes&class=B 只加载 B；无 class 或失效 class 回退第一项并写回", async () => {
    installBase(log)
    routerMock.route!.query = { tab: "classes", class: CLASS_B.id }
    const first = mountPage()
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_B.id]))
    await vi.waitFor(() => expect(log.classRanks[0]?.get("scope_id")).toBe(CLASS_B.id))
    expect(
      first.get('[data-testid="coach-class-' + CLASS_B.id + '"]').attributes("aria-pressed"),
    ).toBe("true")
    expect(routerMock.replace).not.toHaveBeenCalled()
    await vi.waitFor(() => expect(first.text()).toContain("22.2"))
    first.unmount()

    server.resetHandlers()
    setActivePinia(createPinia())
    seed()
    log = newLog()
    installBase(log)
    routerMock.replace.mockClear()
    routerMock.route!.query = { tab: "classes" }
    const second = mountPage()
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id]))
    await vi.waitFor(() => expect(routerMock.replace).toHaveBeenCalled())
    expect(lastReplacedQuery()).toEqual({ tab: "classes", class: CLASS_A.id })
    expect(
      second.get('[data-testid="coach-class-' + CLASS_A.id + '"]').attributes("aria-pressed"),
    ).toBe("true")
    second.unmount()

    server.resetHandlers()
    setActivePinia(createPinia())
    seed()
    log = newLog()
    installBase(log)
    routerMock.replace.mockClear()
    routerMock.route!.query = { tab: "classes", class: "not-exist" }
    const third = mountPage()
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id]))
    await vi.waitFor(() => expect(routerMock.replace).toHaveBeenCalled())
    expect(lastReplacedQuery()).toEqual({ tab: "classes", class: CLASS_A.id })
    expect(
      third.get('[data-testid="coach-class-' + CLASS_A.id + '"]').attributes("aria-pressed"),
    ).toBe("true")
    third.unmount()
  })

  it("切换班级加载中保留旧班统计并标 aria-busy；新响应到达后替换", async () => {
    let releaseB!: () => void
    const gateB = new Promise<void>((resolve) => {
      releaseB = resolve
    })
    installBase(log, {
      stats: async (id) => {
        if (id === CLASS_B.id) await gateB
        return HttpResponse.json(
          statsOf(id, id === CLASS_A.id ? 11.1 : 22.2, id === CLASS_A.id ? 2 : 5),
        )
      },
    })
    routerMock.route!.query = { tab: "classes", class: CLASS_A.id }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("11.1"))
    await clickClass(wrapper, CLASS_B.id)
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id, CLASS_B.id]))
    expect(statsCardText(wrapper)).toContain("11.1")
    expect(wrapper.get('[data-testid="coach-class-stats"] dl').attributes("aria-busy")).toBe("true")
    releaseB()
    await vi.waitFor(() => expect(wrapper.text()).toContain("22.2"))
    expect(statsCardText(wrapper)).not.toContain("11.1")
    expect(
      wrapper.get('[data-testid="coach-class-stats"] dl').attributes("aria-busy"),
    ).toBeUndefined()
    wrapper.unmount()
  })

  it("切班后迟到的旧班统计不得覆盖新班", async () => {
    let releaseA!: () => void
    const gateA = new Promise<void>((resolve) => {
      releaseA = resolve
    })
    let aCalls = 0
    installBase(log, {
      stats: async (id) => {
        if (id === CLASS_A.id) {
          aCalls += 1
          await gateA
          return HttpResponse.json(statsOf(id, 11.1, 2))
        }
        return HttpResponse.json(statsOf(id, 22.2, 5))
      },
    })
    routerMock.route!.query = { tab: "classes", class: CLASS_A.id }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(aCalls).toBe(1))
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="coach-class-' + CLASS_B.id + '"]').exists()).toBe(true),
    )
    await clickClass(wrapper, CLASS_B.id)
    await vi.waitFor(() => expect(wrapper.text()).toContain("22.2"))
    releaseA()
    await new Promise((resolve) => setTimeout(resolve, 20))
    await nextTick()
    expect(statsCardText(wrapper)).toContain("22.2")
    expect(statsCardText(wrapper)).not.toContain("11.1")
    expect(
      wrapper.get('[data-testid="coach-class-stats"] dl').attributes("aria-busy"),
    ).toBeUndefined()
    wrapper.unmount()
  })

  it("班级列表 403 只在班级总览局部无权限；切回排行榜主榜仍可用", async () => {
    installBase(log, {
      classes: () => problemResponse(403, "PERMISSION_DENIED", "当前角色不可读班级"),
    })
    routerMock.route!.query = { tab: "classes" }
    const wrapper = mountPage()
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.find('[data-testid="coach-class-list"]').exists()).toBe(false)
    expect(log.stats).toEqual([])
    expect(log.classRanks).toEqual([])
    expect(log.globalRanks.length).toBeGreaterThan(0)
    await wrapper.get('[data-testid="rank-tab-ranking"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="layout-card"]').exists()).toBe(true))
    expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="rank-scope"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("张三")
    wrapper.unmount()
  })

  it("班级列表为空：显示空态且不请求统计/班内榜", async () => {
    installBase(log, { classes: () => HttpResponse.json(classesPageOf([])) })
    routerMock.route!.query = { tab: "classes" }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.find('[data-testid="coach-empty"]').exists()).toBe(true))
    expect(log.stats).toEqual([])
    expect(log.classRanks).toEqual([])
    expect(wrapper.find('[data-testid="coach-class-stats"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("班级列表失败：错误态可重试，成功后加载首班统计与班内榜", async () => {
    let fail = true
    installBase(log, {
      classes: () =>
        fail
          ? problemResponse(500, "INTERNAL", "班级服务暂时不可用")
          : HttpResponse.json(classesPageOf([CLASS_A])),
    })
    routerMock.route!.query = { tab: "classes" }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("班级服务暂时不可用"))
    fail = false
    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain(CLASS_A.name))
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id]))
    await vi.waitFor(() => expect(log.classRanks).toHaveLength(1))
    expect(log.classes).toBe(2)
    wrapper.unmount()
  })

  it("班级统计失败：统计卡独立错误可重试，班级列表与班内榜仍正常", async () => {
    let fail = true
    installBase(log, {
      stats: (id) =>
        fail
          ? problemResponse(500, "INTERNAL", "统计服务暂时不可用")
          : HttpResponse.json(statsOf(id, 33.3, 2)),
    })
    routerMock.route!.query = { tab: "classes", class: CLASS_A.id }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("统计服务暂时不可用"))
    expect(wrapper.find('[data-testid="coach-class-list"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="coach-class-ranking"]').exists()).toBe(true)
    expect(log.classRanks).toHaveLength(1)
    expect(wrapper.find('[data-testid="coach-class-stats"]').text()).not.toContain("11.1")
    fail = false
    await wrapper
      .get('[data-testid="coach-class-stats"] [data-testid="error-retry"]')
      .trigger("click")
    await vi.waitFor(() => expect(wrapper.text()).toContain("33.3"))
    expect(log.stats).toEqual([CLASS_A.id, CLASS_A.id])
    expect(log.classes).toBe(1)
    expect(log.classRanks).toHaveLength(1)
    wrapper.unmount()
  })

  it("刷新按钮在班级总览重取列表并刷新当前班统计与班内榜，保留当前选择", async () => {
    installBase(log)
    routerMock.route!.query = { tab: "classes", class: CLASS_A.id }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id]))
    await vi.waitFor(() => expect(log.classRanks).toHaveLength(1))
    await wrapper.get('[data-testid="rank-refresh"]').trigger("click")
    await vi.waitFor(() => expect(log.classes).toBe(2))
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_A.id, CLASS_A.id]))
    await vi.waitFor(() => expect(log.classRanks).toHaveLength(2))
    expect(log.classRanks.every((params) => params.get("scope_id") === CLASS_A.id)).toBe(true)
    expect(
      wrapper.get('[data-testid="coach-class-' + CLASS_A.id + '"]').attributes("aria-pressed"),
    ).toBe("true")
    wrapper.unmount()
  })

  it("外部 query 变化同步页签与班级；初始 ?tab=ranking 或带 class 归一为干净 /rank", async () => {
    installBase(log)
    routerMock.route!.query = { tab: "ranking", class: CLASS_B.id }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(log.globalRanks.length).toBeGreaterThan(0))
    expect(log.classes).toBe(0)
    expect(log.stats).toEqual([])
    expect(wrapper.get('[data-testid="rank-tab-ranking"]').attributes("aria-selected")).toBe("true")
    await vi.waitFor(() => expect(routerMock.route!.query).toEqual({}))

    routerMock.route!.query = { tab: "classes", class: CLASS_B.id }
    await nextTick()
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_B.id]))
    expect(
      wrapper.get('[data-testid="coach-class-' + CLASS_B.id + '"]').attributes("aria-pressed"),
    ).toBe("true")

    routerMock.route!.query = { tab: "classes", class: CLASS_A.id }
    await nextTick()
    await vi.waitFor(() => expect(log.stats).toEqual([CLASS_B.id, CLASS_A.id]))
    expect(
      wrapper.get('[data-testid="coach-class-' + CLASS_A.id + '"]').attributes("aria-pressed"),
    ).toBe("true")

    routerMock.route!.query = { tab: "ranking", class: CLASS_A.id }
    await nextTick()
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="rank-tab-ranking"]').attributes("aria-selected")).toBe(
        "true",
      ),
    )
    await vi.waitFor(() => expect(routerMock.route!.query).toEqual({}))
    expect(log.classes).toBe(1)
    expect(log.stats).toEqual([CLASS_B.id, CLASS_A.id])
    wrapper.unmount()
  })

  it("导出入口仍仅 staff 可见", async () => {
    installBase(log)
    const student = mountPage()
    await vi.waitFor(() => expect(log.globalRanks.length).toBeGreaterThan(0))
    expect(student.find('[data-testid="rank-export"]').exists()).toBe(false)
    student.unmount()

    server.resetHandlers()
    setActivePinia(createPinia())
    seed("TEACHER")
    log = newLog()
    installBase(log)
    const teacher = mountPage()
    await vi.waitFor(() => expect(log.globalRanks.length).toBeGreaterThan(0))
    expect(teacher.find('[data-testid="rank-export"]').exists()).toBe(true)
    teacher.unmount()
  })

  it("班级总览只取首屏 100 个，有 next 时明确提示当前显示数量，不假装全量", async () => {
    installBase(log, {
      classes: () =>
        HttpResponse.json({
          ...classesPageOf([CLASS_A]),
          next: "/api/classes?limit=100&status=ACTIVE&cursor=more",
        }),
    })
    routerMock.route!.query = { tab: "classes" }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(log.classes).toBe(1))
    await vi.waitFor(() => expect(wrapper.text()).toContain("显示前 1 个在用班级"))
    expect(wrapper.text()).not.toContain("共 1 个在用班级")
    wrapper.unmount()
  })

  it("班内榜各用自己班级的 my_rank：切班同步更新、null 时条消失，刷新后同当前班", async () => {
    const CLASS_C = { ...CLASS_B, id: "cls-c", name: "算法选班 2403 班" }
    const selfId = "01930000-0000-7000-8000-000000000001"
    const classRow = (userId: string, name: string, overrides: Record<string, unknown> = {}) => ({
      rank: 1,
      user_id: userId,
      username: "s20230001",
      name,
      role: "STUDENT",
      class_name: "",
      team_name: null,
      score: 300,
      week_score: 3,
      last_submit_at: null,
      ...overrides,
    })
    const otherA = classRow("01930000-0000-7000-8000-0000000000b1", "一班同学")
    const otherB = classRow("01930000-0000-7000-8000-0000000000b2", "二班同学")
    const otherC = classRow("01930000-0000-7000-8000-0000000000b3", "三班同学")
    let selfA = classRow(selfId, "张三", { rank: 9, score: 111 })
    const selfC = classRow(selfId, "张三", { rank: 44, score: 222 })
    const globalSelf = classRow(selfId, "全站甲", { rank: 1, score: 999 })

    installBase(log, {
      classes: () => HttpResponse.json(classesPageOf([CLASS_A, CLASS_B, CLASS_C])),
    })
    server.use(
      http.get("/api/rankings", ({ request }) => {
        const params = new URL(request.url).searchParams
        if (params.get("scope") !== "CLASS") {
          return HttpResponse.json({ ...rankingsPage(false), my_rank: globalSelf })
        }
        const scopeId = params.get("scope_id")
        if (scopeId === CLASS_A.id) {
          return HttpResponse.json({
            ...rankingsPage(false),
            items: [otherA, selfA],
            my_rank: selfA,
          })
        }
        if (scopeId === CLASS_B.id) {
          return HttpResponse.json({ ...rankingsPage(false), items: [otherB], my_rank: null })
        }
        return HttpResponse.json({ ...rankingsPage(false), items: [otherC, selfC], my_rank: selfC })
      }),
    )
    routerMock.route!.query = { tab: "classes", class: CLASS_A.id }
    const wrapper = mountPage()
    await vi.waitFor(() => expect(wrapper.text()).toContain("一班同学"))
    const rankingCard = () => wrapper.get('[data-testid="coach-class-ranking"]')
    const bar = () => rankingCard().find('[data-testid="my-rank-bar"]')
    await vi.waitFor(() => expect(bar().exists()).toBe(true))
    expect(bar().text()).toContain("第 9 名")
    expect(bar().text()).toContain("111")
    expect(rankingCard().text()).not.toContain("全站甲")
    let rows = rankingCard().findAll('[data-testid="data-row"]')
    expect(rows).toHaveLength(2)
    expect(rows.find((row) => row.text().includes("张三"))?.text()).toContain("我")
    expect(rows.find((row) => row.text().includes("一班同学"))?.text()).not.toContain("我")

    await clickClass(wrapper, CLASS_B.id)
    await vi.waitFor(() => expect(rankingCard().text()).toContain("二班同学"))
    await vi.waitFor(() => expect(bar().exists()).toBe(false))
    rows = rankingCard().findAll('[data-testid="data-row"]')
    expect(rows).toHaveLength(1)
    expect(rows[0]!.text()).not.toContain("我")

    await clickClass(wrapper, CLASS_C.id)
    await vi.waitFor(() => expect(rankingCard().text()).toContain("三班同学"))
    await vi.waitFor(() => expect(bar().text()).toContain("第 44 名"))
    expect(bar().text()).toContain("222")
    rows = rankingCard().findAll('[data-testid="data-row"]')
    expect(rows.find((row) => row.text().includes("张三"))?.text()).toContain("我")

    await clickClass(wrapper, CLASS_A.id)
    await vi.waitFor(() => expect(bar().text()).toContain("第 9 名"))
    selfA = classRow(selfId, "张三", { rank: 12, score: 333 })
    await wrapper.get('[data-testid="rank-refresh"]').trigger("click")
    await vi.waitFor(() => expect(bar().text()).toContain("第 12 名"))
    expect(bar().text()).toContain("333")
    expect(bar().text()).not.toContain("第 9 名")
    wrapper.unmount()
  })
})
