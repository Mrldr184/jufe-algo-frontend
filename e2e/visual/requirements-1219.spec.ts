import { expect, test, type Locator, type Page } from "@playwright/test"
import {
  FIXED_NOW_ISO,
  MOCK_IDS,
  VISUAL_ROUTES,
  VISUAL_THEMES,
  installApiMocks,
  openVisualRoute,
  type VisualRoute,
  type VisualTheme,
} from "./mocks"

/**
 * dev/1219 需求验收：首页统计卡 AC/提交切换、排行榜 my_rank 置顶条与本人高亮。
 * 只观察用户可见/可用行为（可访问名称、数值、链接、高亮与溢出）；fixture 见 mocks.ts。
 */

const routeOf = (name: string): VisualRoute => {
  const route = VISUAL_ROUTES.find((item) => item.name === name)
  if (!route) throw new Error("VISUAL_ROUTES 缺少路由：" + name)
  return route
}

const HOME = routeOf("home")
const RANK = routeOf("rank")

const cardOf = (page: Page, key: string) =>
  page.locator('[data-testid="home-dashboard-metrics"] [data-card="' + key + '"]')

/** 换面时新旧两面同格叠放，只读当前露出的那一面，避免把隐藏文案当成可见。 */
const activeFaceOf = (card: Locator) => card.locator('[data-face][data-active="true"]')

const pageOverflow = (page: Page) =>
  page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    inner: window.innerWidth,
  }))

const expectNoHorizontalScroll = async (page: Page, label: string): Promise<void> => {
  const overflow = await pageOverflow(page)
  expect(overflow.doc, label + "：页面出现横向滚动").toBeLessThanOrEqual(overflow.inner + 1)
  expect(overflow.body, label + "：body 出现横向滚动").toBeLessThanOrEqual(overflow.inner + 1)
}

const openHome = async (page: Page, theme: VisualTheme = "light"): Promise<void> => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openVisualRoute(page, HOME, theme)
  await expect(page.getByTestId("dashboard-career-ac")).toBeVisible()
}

const openRank = async (page: Page, theme: VisualTheme = "light"): Promise<void> => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openVisualRoute(page, RANK, theme)
  await expect(page.getByTestId("data-row").first()).toBeVisible()
}

const zeroAcComparison = () => ({
  ac_submits: 0,
  previous_ac_submits: 0,
  delta: 0,
  delta_percent: 0,
  direction: "FLAT",
})

const dashboardAvailability = {
  submit_history_available: true,
  ac_detail_available: false,
  excluded_platforms: ["LEETCODE"],
}

const zeroOverview = (submits: unknown) => ({
  user_id: MOCK_IDS.student,
  career_ac_submits: 0,
  career_solved_problems: 0,
  today_ac_submits: 0,
  year: zeroAcComparison(),
  month: zeroAcComparison(),
  week: zeroAcComparison(),
  submits,
  availability: dashboardAvailability,
})

/** 只有 WA 提交、尚无 AC 的新号：六项 AC 全 0，但提交口径非 0，不能被当成空态。 */
const ONLY_WA_OVERVIEW = zeroOverview({
  career: 37,
  today: 3,
  year: { submits: 12, previous_submits: 8, delta: 4, delta_percent: 50, direction: "UP" },
  month: { submits: 5, previous_submits: 5, delta: 0, delta_percent: 0, direction: "FLAT" },
  week: { submits: 3, previous_submits: 0, delta: 3, delta_percent: null, direction: "UP" },
})

const EMPTY_OVERVIEW = zeroOverview({
  career: 0,
  today: 0,
  year: { submits: 0, previous_submits: 0, delta: 0, delta_percent: 0, direction: "FLAT" },
  month: { submits: 0, previous_submits: 0, delta: 0, delta_percent: 0, direction: "FLAT" },
  week: { submits: 0, previous_submits: 0, delta: 0, delta_percent: null, direction: "FLAT" },
})

test("统计卡：默认 AC，hover 逐卡切到提交标签/值/对比，离开恢复", async ({ page }) => {
  await openHome(page)
  const metrics = page.getByTestId("home-dashboard-metrics")
  await expect(metrics).toBeVisible()
  await expect(page.locator(".home-stats-hint-hover")).toBeVisible()
  await expect(page.locator(".home-stats-hint-hover")).toHaveText("悬停或聚焦卡片看提交数")
  await expect(page.locator(".home-stats-hint-touch")).toBeHidden()

  const career = cardOf(page, "career-ac")
  await expect(career).toHaveAttribute("role", "button")
  await expect(career).toHaveAttribute("data-showing", "ac")
  await expect(career).toHaveAttribute("aria-pressed", "false")
  await expect(career).toContainText("累计 AC 次数")
  await expect(page.getByTestId("dashboard-career-ac")).toHaveText("712")

  const alternates = [
    { key: "career-ac", label: "累计提交次数", value: "1,024" },
    { key: "today-ac", label: "今日提交", value: "41" },
    { key: "year-ac", label: "本年提交", value: "386" },
    { key: "month-ac", label: "本月提交", value: "120" },
    { key: "week-ac", label: "本周提交", value: "30" },
  ]
  for (const item of alternates) {
    const card = cardOf(page, item.key)
    await card.hover()
    await expect(card).toHaveAttribute("data-showing", "submits")
    await expect(card).toHaveAttribute("aria-pressed", "true")
    await expect(activeFaceOf(card)).toContainText(item.label)
    await expect(card.locator(".home-stat-switch-opt[data-on='true']")).toHaveText("提交")
    await expect(page.getByTestId("dashboard-" + item.key)).toHaveText(item.value)
  }

  // 三周期提交对比：涨/平/上期为 0 的文案与 ARIA 名称均来自后端数据
  const year = cardOf(page, "year-ac")
  await year.hover()
  await expect(year).toHaveAttribute("data-showing", "submits")
  await expect(page.getByTestId("dashboard-year-ac")).toHaveText("386")
  await expect(year).toHaveAttribute("aria-label", /本年提交 386，较上期 \+28\.7%/)
  await expect(year).toHaveAttribute("aria-label", /当前显示本年提交/)
  await expect(page.getByTestId("dashboard-year-ac-delta")).toContainText("+28.7%")
  await expect(page.getByTestId("dashboard-year-ac-delta")).toHaveAttribute("data-direction", "UP")
  await expect(activeFaceOf(year)).toContainText("较上期")
  await expect(activeFaceOf(year).locator('[title="上期提交 300 次"]')).toHaveCount(1)

  const month = cardOf(page, "month-ac")
  await month.hover()
  await expect(month).toHaveAttribute("data-showing", "submits")
  await expect(page.getByTestId("dashboard-month-ac")).toHaveText("120")
  await expect(month).toHaveAttribute("aria-label", /本月提交 120，较上期 0\.0%/)
  await expect(page.getByTestId("dashboard-month-ac-delta")).toContainText("0.0%")
  await expect(page.getByTestId("dashboard-month-ac-delta")).toHaveAttribute(
    "data-direction",
    "FLAT",
  )

  const week = cardOf(page, "week-ac")
  // 本周 AC 与提交的上期都是 0：两面都只留中性「较上期 0 次」，不出现箭头/破折号
  await expect(activeFaceOf(week)).toContainText("较上期 0 次")
  await expect(activeFaceOf(week)).not.toContainText("↑")
  await expect(activeFaceOf(week)).not.toContainText("—")
  await expect(page.getByTestId("dashboard-week-ac-delta")).toHaveCount(0)
  await week.hover()
  await expect(week).toHaveAttribute("data-showing", "submits")
  await expect(page.getByTestId("dashboard-week-ac")).toHaveText("30")
  const weekSubmitFace = activeFaceOf(week)
  await expect(weekSubmitFace).toContainText("较上期 0 次")
  await expect(weekSubmitFace).not.toContainText("NaN")
  await expect(weekSubmitFace).not.toContainText("Infinity")
  await expect(weekSubmitFace).not.toContainText("↑")
  await expect(weekSubmitFace).not.toContainText("—")
  await expect(page.getByTestId("dashboard-week-ac-delta")).toHaveCount(0)
  await expect(week).toHaveAttribute("aria-label", /本周提交 30，较上期 0 次。当前显示本周提交/)
  await expect(week).not.toHaveAttribute("aria-label", /—/)

  await page.mouse.move(0, 0)
  await expect(metrics.locator('[data-showing="submits"]')).toHaveCount(0)
  await expect(career).toHaveAttribute("data-showing", "ac")
  await expect(career).toHaveAttribute("aria-pressed", "false")
  await expect(activeFaceOf(career)).toContainText("累计 AC 次数")
  await expect(career.locator(".home-stat-switch-opt[data-on='true']")).toHaveText("AC")
  await expect(page.getByTestId("dashboard-career-ac")).toHaveText("712")
})

test("统计卡：键盘 focus 切换、Enter 钉住、Escape 回 AC；触控 pointerup 切换；总题数卡不切换", async ({
  page,
}) => {
  await openHome(page)
  const metrics = page.getByTestId("home-dashboard-metrics")
  await expect(metrics.locator('[role="button"]')).toHaveCount(5)

  const solved = cardOf(page, "career-solved")
  await expect(solved).not.toHaveAttribute("role")
  await expect(solved).not.toHaveAttribute("tabindex")
  await expect(solved).not.toHaveAttribute("data-showing")
  await expect(solved).not.toHaveAttribute("aria-pressed")
  expect(await solved.evaluate((el) => (el as HTMLElement).tabIndex)).toBe(-1)
  await expect(page.getByRole("button", { name: /总题数/ })).toHaveCount(0)
  await solved.hover()
  await page.waitForTimeout(250)
  await expect(activeFaceOf(solved)).toContainText("累计通过题")
  await expect(solved.locator(".home-stat-switch")).toHaveCount(0)
  await expect(page.getByTestId("dashboard-career-solved")).toHaveText("642")
  await page.mouse.move(0, 0)

  const career = cardOf(page, "career-ac")
  const today = cardOf(page, "today-ac")
  const tabToCareer = async (): Promise<void> => {
    let reached = false
    for (let step = 0; step < 80 && !reached; step += 1) {
      await page.keyboard.press("Tab")
      reached = await career.evaluate((el) => el === document.activeElement)
    }
    expect(reached, "Tab 应能到达可切换的统计卡").toBe(true)
  }

  await tabToCareer()
  await expect(career).toBeFocused()
  await expect(career).toHaveAttribute("data-showing", "submits")
  await expect(page.getByTestId("dashboard-career-ac")).toHaveText("1,024")

  await page.keyboard.press("Enter")
  await page.keyboard.press("Tab")
  await expect(today).toBeFocused()
  await expect(today).toHaveAttribute("data-showing", "submits")
  await expect(career, "失焦后已钉住的卡保持提交态").toHaveAttribute("data-showing", "submits")

  await page.keyboard.press("Escape")
  await expect(today).toHaveAttribute("data-showing", "ac")
  await expect(career).toHaveAttribute("data-showing", "submits")

  await page.getByTestId("home-stats-title").click()
  await expect(career).toHaveAttribute("data-showing", "ac")
  await expect(today).toHaveAttribute("data-showing", "ac")

  await tabToCareer()
  await expect(career).toHaveAttribute("data-showing", "submits")
  await page.keyboard.press("Escape")
  await expect(career).toHaveAttribute("data-showing", "ac")
  await page.keyboard.press("Enter")
  await expect(career).toHaveAttribute("data-showing", "submits")

  await page.getByTestId("home-stats-title").click()
  await expect(career).toHaveAttribute("data-showing", "ac")
  await career.evaluate((el) => {
    el.dispatchEvent(new PointerEvent("pointerup", { pointerType: "touch", bubbles: true }))
  })
  await expect(career).toHaveAttribute("data-showing", "submits")
  await expect(page.getByTestId("dashboard-career-ac")).toHaveText("1,024")
  await page.getByTestId("home-stats-title").click()
  await expect(career).toHaveAttribute("data-showing", "ac")
})

test("只有 WA 提交的账号仍是数据态：AC 为 0 时可切到提交口径", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openVisualRoute(page, HOME, "light", { overview: ONLY_WA_OVERVIEW })
  await expect(page.getByTestId("dashboard-career-ac")).toBeVisible()
  await expect(page.getByTestId("home-dashboard").getByTestId("empty-state")).toHaveCount(0)
  await expect(page.getByTestId("dashboard-career-ac")).toHaveText("0")
  await expect(page.getByTestId("dashboard-career-solved")).toHaveText("0")

  const career = cardOf(page, "career-ac")
  await career.hover()
  await expect(career).toHaveAttribute("data-showing", "submits")
  await expect(activeFaceOf(career)).toContainText("累计提交次数")
  await expect(page.getByTestId("dashboard-career-ac")).toHaveText("37")

  const year = cardOf(page, "year-ac")
  await year.hover()
  await expect(year).toHaveAttribute("data-showing", "submits")
  await expect(page.getByTestId("dashboard-year-ac")).toHaveText("12")
  await expect(page.getByTestId("dashboard-year-ac-delta")).toContainText("+50.0%")

  await page.mouse.move(0, 0)
  await expect(career).toHaveAttribute("data-showing", "ac")
  await expect(page.getByTestId("dashboard-career-ac")).toHaveText("0")
})

test("六项 AC 与提交都为 0 时才进入空态", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await openVisualRoute(page, HOME, "light", { overview: EMPTY_OVERVIEW })
  const dashboard = page.getByTestId("home-dashboard")
  await expect(dashboard.getByTestId("empty-state")).toBeVisible()
  await expect(dashboard).toContainText("还没有刷题数据")
  await expect(page.getByTestId("home-dashboard-metrics")).toHaveCount(0)
})

test("排行榜置顶条：my_rank 第 65 名不在当前页时显示排名、[我] 与 UserLink", async ({ page }) => {
  await openRank(page)
  const bar = page.getByTestId("my-rank-bar")
  await expect(bar).toBeVisible()
  await expect(bar).toContainText("我的排名")
  await expect(bar).toContainText("第 65 名")
  await expect(bar).toContainText("林晓")
  await expect(bar.getByText("我", { exact: true })).toBeVisible()
  await expect(bar.getByRole("link", { name: /林晓/ })).toHaveAttribute(
    "href",
    "/users/" + MOCK_IDS.student,
  )
  await expect(bar).toContainText("已解决题数")
  expect(await bar.locator("dd").allTextContents()).toEqual(["182", "12"])

  // 第 65 名不在当前页：表里没有这位登录者，也没有另一枚 [我]
  await expect(page.getByTestId("data-row")).toHaveCount(12)
  await expect(page.getByTestId("data-row").filter({ hasText: "林晓" })).toHaveCount(0)
  const barBox = await bar.boundingBox()
  const firstRowBox = await page.getByTestId("data-row").first().boundingBox()
  expect(barBox).not.toBeNull()
  expect(firstRowBox).not.toBeNull()
  expect(barBox!.y + barBox!.height).toBeLessThanOrEqual(firstRowBox!.y + 1)
})

test("排行榜切周期与范围：my_rank 始终对应登录者，同页自己行高亮并标 [我]", async ({ page }) => {
  await openRank(page)
  const bar = page.getByTestId("my-rank-bar")
  const period = page.getByTestId("rank-period")
  const scope = page.getByTestId("rank-scope")
  const selfRow = page.getByTestId("data-row").filter({ hasText: "林晓" })
  const selfLink = bar.getByRole("link", { name: /林晓/ })
  await expect(bar).toContainText("第 65 名")

  // 切到本周：登录者进入当前页（第 4 名），置顶条与行内是同一用户、同一名次
  await period.selectOption("WEEK")
  await expect(period).toHaveValue("WEEK")
  await expect(bar).toContainText("第 4 名")
  await expect(bar).toContainText("林晓")
  await expect(selfLink).toHaveAttribute("href", "/users/" + MOCK_IDS.student)
  expect(await bar.locator("dd").allTextContents()).toEqual(["101", "101"])
  await expect(selfRow).toHaveCount(1)
  await expect(selfRow.getByRole("cell").first()).toHaveText("4")
  await expect(selfRow.getByRole("link", { name: /林晓/ })).toHaveAttribute(
    "href",
    "/users/" + MOCK_IDS.student,
  )
  await expect(selfRow.getByText("我", { exact: true })).toBeVisible()
  const otherRow = page.getByTestId("data-row").filter({ hasNotText: "林晓" }).first()
  expect(await selfRow.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe(
    await otherRow.evaluate((el) => getComputedStyle(el).backgroundColor),
  )

  // 切到我的班级（本周）：置顶条随同一用户更新，表内仍高亮自己
  await expect(scope.locator('option[value="CLASS"]')).toHaveCount(1)
  await scope.selectOption("CLASS")
  await expect(scope).toHaveValue("CLASS")
  await expect(bar).toContainText("第 7 名")
  await expect(bar).toContainText("林晓")
  expect(await bar.locator("dd").allTextContents()).toEqual(["50", "50"])
  await expect(selfRow).toHaveCount(1)
  await expect(selfRow.getByRole("cell").first()).toHaveText("7")
  await expect(selfRow.getByText("我", { exact: true })).toBeVisible()
  await expect(selfLink).toHaveAttribute("href", "/users/" + MOCK_IDS.student)

  // 同范围内切回生涯：名次仍是第 7，分值随快照更新
  await period.selectOption("CAREER")
  await expect(period).toHaveValue("CAREER")
  await expect(bar).toContainText("第 7 名")
  expect(await bar.locator("dd").allTextContents()).toEqual(["700", "55"])
  await expect(selfRow).toHaveCount(1)
  await expect(selfRow.getByText("我", { exact: true })).toBeVisible()

  // 切回全站生涯：自己不在当前页，置顶条回到第 65 名且表内不再有 [我]
  await scope.selectOption("GLOBAL")
  await expect(scope).toHaveValue("GLOBAL")
  await expect(bar).toContainText("第 65 名")
  await expect(selfLink).toHaveAttribute("href", "/users/" + MOCK_IDS.student)
  await expect(selfRow).toHaveCount(0)
  await expect(page.getByTestId("data-row").getByText("我", { exact: true })).toHaveCount(0)

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(bar).toBeVisible()
  await expect(bar).toContainText("第 65 名")
  await expectNoHorizontalScroll(page, "排行榜置顶条 390")
})

test("my_rank 为 null：排行榜不渲染置顶条，也不为空条占位", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  // 教师不在榜单资格集合中：接口返回 my_rank: null（见 mocks.ts rankingSnapshot）
  await installApiMocks(page, "teacher")
  await page.goto("/rank")
  await page.waitForLoadState("networkidle")
  await expect(page.getByTestId("rank-refresh")).toBeVisible()
  await expect(page.getByTestId("data-row").first()).toBeVisible()
  await expect(page.getByTestId("my-rank-bar")).toHaveCount(0)
  await expect(page.getByText("我的排名", { exact: true })).toHaveCount(0)
  const gap = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="layout-card"]') as HTMLElement
    const table = document.querySelector('[data-testid="table-scroll"]') as HTMLElement
    return table.getBoundingClientRect().top - card.getBoundingClientRect().top
  })
  expect(gap, "置顶条为 null 时表格应直接从卡片顶部开始，不留空位").toBeLessThanOrEqual(2)
  await expectNoHorizontalScroll(page, "无置顶条排行榜 1440")
})

for (const theme of VISUAL_THEMES) {
  test(
    "关键状态 · " + theme + " · 统计提交态与排行榜置顶条在 1440/390 不溢出",
    async ({ page }) => {
      await openHome(page, theme)
      const year = cardOf(page, "year-ac")
      await year.hover()
      await expect(year).toHaveAttribute("data-showing", "submits")
      await expect(page.getByTestId("dashboard-year-ac")).toHaveText("386")
      await expect(activeFaceOf(year)).toContainText("+28.7%")
      await expectNoHorizontalScroll(page, theme + " 首页 1440 提交态")

      await page.setViewportSize({ width: 390, height: 844 })
      await page.mouse.move(0, 0)
      await expect(year).toHaveAttribute("data-showing", "ac")
      await year.hover()
      await expect(year).toHaveAttribute("data-showing", "submits")
      await expect(page.getByTestId("dashboard-year-ac")).toHaveText("386")
      await expectNoHorizontalScroll(page, theme + " 首页 390 提交态")

      await page.goto("/rank")
      await page.waitForLoadState("networkidle")
      const bar = page.getByTestId("my-rank-bar")
      await expect(bar).toBeVisible()
      await expect(bar).toContainText("第 65 名")
      await expect(bar).toContainText("林晓")
      await expectNoHorizontalScroll(page, theme + " 排行榜 390 置顶条")

      await page.setViewportSize({ width: 1440, height: 900 })
      await expect(bar).toBeVisible()
      await expect(bar).toContainText("第 65 名")
      await expectNoHorizontalScroll(page, theme + " 排行榜 1440 置顶条")
    },
  )
}
