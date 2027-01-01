import { expect, test, type Page } from "@playwright/test"
import { FIXED_NOW_ISO, installApiMocks, MOCK_IDS } from "./mocks"

/**
 * 页面切换缓存回归（KeepAlive 白名单 + 激活后台刷新）。
 *
 * 覆盖：
 * - 回访缓存页旧内容立即出现，激活后后台刷新请求真的发出并更新数据；首访只请求一次；
 * - 首次访问后的列表页/首页回访不出现可见 LoadingState；白名单列表页后台刷新请求发出；
 * - 登出换号后 KeepAlive 会话 key 变化，旧用户缓存不出现，新用户数据重新加载。
 *
 * 不锁 DOM 结构/class：断言内容可见、LoadingState 不出来、请求计数与导航结果。
 */

const pathnameOf = (page: Page): string => new URL(page.url()).pathname

const nextPaint = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

/** 窄屏（390 项目）侧栏是抽屉：先点汉堡再点菜单；桌面直接点 */
const openSidebarIfNarrow = async (page: Page): Promise<void> => {
  const width = page.viewportSize()?.width ?? 1280
  if (width > 860) return
  await page.getByTestId("sidebar-hamburger").click()
}

const clickNav = async (page: Page, href: string): Promise<void> => {
  await openSidebarIfNarrow(page)
  await page.locator('[data-testid="sidebar-nav"] a[href="' + href + '"]').click()
  await expect.poll(() => pathnameOf(page)).toBe(href)
}

const openAccountMenu = async (page: Page): Promise<void> => {
  await openSidebarIfNarrow(page)
  await page.getByTestId("account-trigger").click()
}

/** 按 pathname 计数 GET 请求；statistics 按路径段汇总（主页统计总览与年度热力图） */
const makeRequestCounter = (page: Page) => {
  const counts = new Map<string, number>()
  page.on("request", (request) => {
    if (request.method() !== "GET") return
    const pathname = new URL(request.url()).pathname
    counts.set(pathname, (counts.get(pathname) ?? 0) + 1)
  })
  return {
    count: (pathname: string): number => counts.get(pathname) ?? 0,
    statisticsCount: (): number =>
      [...counts.entries()]
        .filter(([pathname]) => pathname.includes("/statistics"))
        .reduce((sum, [, value]) => sum + value, 0),
  }
}

/**
 * 数据网关：hold() 之后所有 /api 数据响应先挂起（模拟慢接口），
 * 用来证明返回缓存页时展示的是旧内容而不是等待加载态的页面。
 */
const installApiGate = async (page: Page) => {
  const gate = deferred<void>()
  let holding = false
  await page.route(
    (url) => url.pathname.startsWith("/api/") && url.pathname !== "/api/auth/session",
    async (route) => {
      if (holding) await gate.promise
      await route.fallback()
    },
  )
  return {
    hold: (): void => {
      holding = true
    },
    release: (): void => {
      gate.resolve()
    },
  }
}

/* ------------------------------------------------------------------ *
 * 任务列表的活动数据集（用于验证后台刷新真的更新了数据）
 * ------------------------------------------------------------------ */

const TASK_ACTIVE_BASE = {
  description: "",
  creator_id: MOCK_IDS.teacher,
  creator_role: "TEACHER",
  start_at: "2026-12-01T00:00:00Z",
  due_at: "2099-01-01T00:00:00Z",
  status: "ACTIVE",
  created_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-01T00:00:00Z",
  archived_at: null,
  targets: [
    {
      type: "CLASS",
      target_id: MOCK_IDS.classId,
      name: "计算机科学与技术 2401 班（算法方向·示范班）",
      member_count: 12,
    },
  ],
  items: [],
  item_count: 1,
  my_completed: false,
}

const taskOf = (id: string, title: string) => ({ ...TASK_ACTIVE_BASE, id, title })

const tasksPayload = (items: unknown[]) => ({
  items,
  self: "/api/tasks",
  first: "/api/tasks",
  prev: null,
  next: null,
  last: "",
  data_synced_at: "2026-12-09T01:20:00Z",
})

const jsonResponse = (status: number, body: unknown) => ({
  status,
  contentType: "application/json; charset=utf-8",
  body: JSON.stringify(body),
})

/* ------------------------------------------------------------------ *
 * 1. 任务页：回访 0 加载态 + 激活后台刷新更新 + 首访不重复请求
 * ------------------------------------------------------------------ */

test("回访任务页：旧内容立即显示、无可见加载态，激活后后台刷新并更新，首访不重复请求", async ({
  page,
}) => {
  await installApiMocks(page, "student")

  const oldTitle = "缓存任务·旧"
  const newTitle = "缓存任务·新"
  const refreshGate = deferred<void>()
  let tasksCalls = 0

  await page.route(
    (url) => url.pathname === "/api/tasks",
    async (route) => {
      tasksCalls += 1
      if (tasksCalls === 1) {
        await route.fulfill(jsonResponse(200, tasksPayload([taskOf("task-old", oldTitle)])))
        return
      }
      await refreshGate.promise
      await route.fulfill(jsonResponse(200, tasksPayload([taskOf("task-new", newTitle)])))
    },
  )

  await page.goto("/tasks")
  await expect(page.getByTestId("data-row").filter({ hasText: oldTitle })).toBeVisible()
  await nextPaint(page)
  expect(tasksCalls, "首访只应发出一次任务列表请求（首次激活不重复加载）").toBe(1)

  await clickNav(page, "/rank")
  await expect(page.getByTestId("data-row").first()).toBeVisible()

  await clickNav(page, "/tasks")
  const oldRow = page.getByTestId("data-row").filter({ hasText: oldTitle })
  await expect(oldRow, "回访应先显示缓存页的旧内容").toBeVisible({ timeout: 3000 })
  await expect.poll(() => tasksCalls, { message: "激活后应发出后台刷新请求" }).toBe(2)
  await expect(page.getByTestId("loading-state"), "缓存页回访不应出现加载态").toHaveCount(0)

  await nextPaint(page)
  await expect(oldRow, "后台刷新未完成前应保留旧内容").toBeVisible()
  await expect(page.getByTestId("loading-state"), "后台刷新期间不应出现加载态").toHaveCount(0)
  await expect(page.getByText(newTitle)).toHaveCount(0)

  refreshGate.resolve()
  await expect(page.getByTestId("data-row").filter({ hasText: newTitle })).toBeVisible()
  await expect(oldRow).toHaveCount(0)
})

/* ------------------------------------------------------------------ *
 * 2. 首页：缓存页与卡片保留旧内容并后台刷新
 * ------------------------------------------------------------------ */

test("回访首页：卡片保留旧内容、无加载态，卡片后台刷新请求发出", async ({ page }) => {
  // 赛历 fixture 以 FIXED_NOW_ISO 为基准；这里不固定时钟时，运行日晚于 fixture 窗口会返回空列表。
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  await installApiMocks(page, "student")
  const counter = makeRequestCounter(page)
  const gate = await installApiGate(page)

  await page.goto("/")
  await expect(page.getByTestId("home-dashboard-metrics")).toBeVisible()
  await expect(page.getByTestId("home-announcements-list")).toBeVisible()
  await expect(page.getByTestId("home-submissions-list")).toBeVisible()

  await clickNav(page, "/me/profile")
  const before = {
    bulletins: counter.count("/api/bulletins"),
    submissions: counter.count("/api/submissions"),
    calendar: counter.count("/api/contest-calendar"),
    statistics: counter.statisticsCount(),
  }

  gate.hold()
  await clickNav(page, "/")
  await nextPaint(page)

  await expect(
    page.getByTestId("home-dashboard-metrics"),
    "回访首页应保留旧卡片内容（不是重新挂载的空卡）",
  ).toBeVisible({ timeout: 2000 })
  await expect(page.getByTestId("home-announcements-list")).toBeVisible()
  await expect(page.getByTestId("loading-state"), "首页回访不应出现加载态").toHaveCount(0)

  await expect
    .poll(() => counter.count("/api/bulletins"), { message: "公告卡片激活后应后台刷新" })
    .toBeGreaterThan(before.bulletins)
  await expect
    .poll(() => counter.count("/api/submissions"), { message: "提交卡片激活后应后台刷新" })
    .toBeGreaterThan(before.submissions)
  await expect
    .poll(() => counter.count("/api/contest-calendar"), { message: "赛程卡片激活后应后台刷新" })
    .toBeGreaterThan(before.calendar)
  await expect
    .poll(() => counter.statisticsCount(), { message: "主页统计总览与年度热力图激活后应后台刷新" })
    .toBeGreaterThan(before.statistics)

  gate.release()
})

/* ------------------------------------------------------------------ *
 * 3. 其余白名单列表页：回访复用缓存 + 后台刷新请求
 * ------------------------------------------------------------------ */

test("回访排行榜/团队/比赛/文化列表：缓存内容保留、无加载态、激活后刷新", async ({ page }) => {
  await installApiMocks(page, "student")
  const counter = makeRequestCounter(page)
  const gate = await installApiGate(page)

  const specs: Array<{
    href: string
    endpoint: string
    content: () => ReturnType<Page["getByTestId"]>
  }> = [
    {
      href: "/rank",
      endpoint: "/api/rankings",
      content: () => page.getByTestId("data-row").first(),
    },
    {
      href: "/teams",
      endpoint: "/api/team-applications",
      content: () => page.getByTestId("data-row").first(),
    },
    {
      href: "/contests",
      endpoint: "/api/contests",
      content: () => page.getByTestId("contest-card").first(),
    },
    {
      href: "/culture",
      endpoint: "/api/culture/articles",
      content: () => page.getByTestId("culture-list"),
    },
  ]

  await page.goto("/")
  await expect(page.getByTestId("home-dashboard-metrics")).toBeVisible()

  for (const spec of specs) {
    await clickNav(page, spec.href)
    await expect(spec.content()).toBeVisible()
  }

  const before = new Map(specs.map((spec) => [spec.endpoint, counter.count(spec.endpoint)]))

  gate.hold()
  for (const spec of specs) {
    await clickNav(page, spec.href)
    await expect(spec.content(), spec.href + " 回访应显示缓存内容").toBeVisible({ timeout: 2500 })
    await expect
      .poll(() => counter.count(spec.endpoint), {
        message: spec.href + " 激活后应发出后台刷新请求",
      })
      .toBeGreaterThan(before.get(spec.endpoint) ?? 0)
    await nextPaint(page)
    await expect(spec.content(), spec.href + " 后台刷新期间应保留旧内容").toBeVisible()
    await expect(page.getByTestId("loading-state"), spec.href + " 回访不应出现加载态").toHaveCount(
      0,
    )
  }
  gate.release()
})

/* ------------------------------------------------------------------ *
 * 4. 会话隔离：登出换号后旧缓存不出现
 * ------------------------------------------------------------------ */

const USER_A = {
  id: MOCK_IDS.student,
  username: "s2024001",
  name: "林晓",
  role: "STUDENT",
  student_id: "2024001234",
  avatar_url: "",
}

const USER_B = {
  id: "0192f0c4-0000-7000-8000-000000000099",
  username: "s2024009",
  name: "李四",
  role: "STUDENT",
  student_id: "2024002009",
  avatar_url: "",
}

const sessionBody = (user: typeof USER_A | typeof USER_B) => ({
  user,
  csrf_token: "mock-visual-csrf-token",
  must_change_password: false,
})

const problemBody = (status: number, code: string, detail: string) => ({
  type: "about:blank",
  title: code,
  status,
  code,
  detail,
  trace_id: "mock-visual-trace",
})

test("会话切换隔离：登出换号后旧用户缓存不出现，新用户重新加载", async ({ page }) => {
  let currentUser: typeof USER_A | typeof USER_B | null = USER_A
  const bGate = deferred<void>()
  let bRequests = 0

  await installApiMocks(page, "student")
  await page.route(
    (url) => url.pathname === "/api/auth/session",
    async (route) => {
      const method = route.request().method()
      if (method === "DELETE") {
        currentUser = null
        await route.fallback()
        return
      }
      if (method === "POST") {
        currentUser = USER_B
        await route.fulfill(jsonResponse(201, sessionBody(USER_B)))
        return
      }
      if (currentUser) {
        await route.fulfill(jsonResponse(200, sessionBody(currentUser)))
        return
      }
      await route.fulfill({
        status: 401,
        contentType: "application/problem+json; charset=utf-8",
        body: JSON.stringify(problemBody(401, "UNAUTHENTICATED", "请先登录")),
      })
    },
  )
  await page.route(
    (url) => url.pathname === "/api/tasks",
    async (route) => {
      if (currentUser?.id === USER_B.id) {
        bRequests += 1
        await bGate.promise
        await route.fulfill(jsonResponse(200, tasksPayload([taskOf("task-b", "乙的任务")])))
        return
      }
      if (currentUser?.id === USER_A.id) {
        await route.fulfill(jsonResponse(200, tasksPayload([taskOf("task-a", "甲的缓存任务")])))
        return
      }
      // 登出后、跳转登录页前的匿名请求：空列表，不把旧用户数据写进匿名缓存
      await route.fulfill(jsonResponse(200, tasksPayload([])))
    },
  )

  await page.goto("/tasks")
  await expect(page.getByTestId("data-row").filter({ hasText: "甲的缓存任务" })).toBeVisible()

  await openAccountMenu(page)
  await page.getByTestId("account-logout").click()
  await expect.poll(() => pathnameOf(page)).toBe("/login")

  await page.locator('input[name="username"]').fill("s2024009")
  await page.locator('input[name="password"]').fill("mock-password")
  await page.locator('form button[type="submit"]').click()
  await expect.poll(() => pathnameOf(page)).toBe("/")

  await clickNav(page, "/tasks")
  await expect
    .poll(() => bRequests, { message: "新用户应重新请求任务列表" })
    .toBeGreaterThanOrEqual(1)
  await nextPaint(page)
  await expect(page.getByText("甲的缓存任务"), "旧用户的缓存内容不应出现").toHaveCount(0)

  bGate.resolve()
  await expect(page.getByTestId("data-row").filter({ hasText: "乙的任务" })).toBeVisible({
    timeout: 5000,
  })
  await expect(page.getByText("甲的缓存任务")).toHaveCount(0)
})
