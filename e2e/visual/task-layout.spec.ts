import { expect, test, type Locator, type Page } from "@playwright/test"
import {
  VISUAL_ROUTES,
  VISUAL_THEMES,
  openVisualRoute,
  type VisualRoute,
  type VisualTheme,
} from "./mocks"

/**
 * 任务页布局几何回归（三主题；该 spec 已被 mobile project testIgnore，只在 desktop 项目跑，
 * 用例内显式切 1440 / 1024 / 390 视口做断言）。
 *
 * 只断言用户可见的几何结果：
 * - 过期任务的截止时间内容与「已过期」徽标完整落在截止时间列内，不碰到状态列徽标；
 * - 1440 下状态 tabs 与「对象筛选」标签 + 下拉同一视觉行、纵向中心对齐；
 * - 390 下工具条可换行且控件互不重叠，页面无横向滚动。
 */

const TASKS_ROUTE: VisualRoute = {
  name: "tasks",
  path: "/tasks",
  session: "student",
  note: "任务列表：过期截止时间列宽与工具条对齐",
  landmark: (page) => page.getByTestId("task-refresh"),
  ready: (page) => page.getByTestId("data-row").first(),
}

const visualRoute = (name: string): VisualRoute => {
  const found = VISUAL_ROUTES.find((route) => route.name === name)
  if (!found) throw new Error("VISUAL_ROUTES 缺少路由：" + name)
  return found
}

const ADMIN_TASKS_ROUTE = visualRoute("dashboard-tasks")

/** 仍保持字段标签在上的共享工具条页面；排行榜已改为标签与下拉同行，由下方单独用例守护。 */
const SHARED_FIELD_CASES: Array<{
  route: VisualRoute
  pageName: string
  fields: Array<[testId: string, label: string]>
}> = [
  {
    route: visualRoute("me-submissions"),
    pageName: "我的提交",
    fields: [
      ["submissions-platform", "平台"],
      ["submissions-verdict", "判题"],
    ],
  },
]

interface Rect {
  left: number
  top: number
  right: number
  bottom: number
}

const settle = async (page: Page): Promise<void> => {
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    })
  })
}

const label = (theme: VisualTheme, viewport: string, pageName: string): string =>
  pageName + " / " + theme + " / " + viewport

const rectOf = (box: { x: number; y: number; width: number; height: number }): Rect => ({
  left: box.x,
  top: box.y,
  right: box.x + box.width,
  bottom: box.y + box.height,
})

const centerY = (rect: Rect): number => (rect.top + rect.bottom) / 2

const overlaps = (a: Rect, b: Rect): boolean =>
  a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top

const boxOf = async (locator: Locator, what: string): Promise<Rect> => {
  const box = await locator.boundingBox()
  expect(box, what + " 应可见").not.toBeNull()
  if (!box) throw new Error(what + " 应可见")
  return rectOf(box)
}

const expectWithin = (inner: Rect, outer: Rect, what: string): void => {
  const tolerance = 1
  expect(inner.left, what + " 左边越界：" + JSON.stringify(inner)).toBeGreaterThanOrEqual(
    outer.left - tolerance,
  )
  expect(inner.right, what + " 右边越界：" + JSON.stringify(inner)).toBeLessThanOrEqual(
    outer.right + tolerance,
  )
  expect(inner.top, what + " 上边越界：" + JSON.stringify(inner)).toBeGreaterThanOrEqual(
    outer.top - tolerance,
  )
  expect(inner.bottom, what + " 下边越界：" + JSON.stringify(inner)).toBeLessThanOrEqual(
    outer.bottom + tolerance,
  )
}

const expectNoPageOverflow = async (page: Page, what: string): Promise<void> => {
  const metrics = await page.evaluate(() => ({
    documentWidth: document.documentElement.scrollWidth,
    bodyWidth: document.body.scrollWidth,
    viewportWidth: window.innerWidth,
  }))
  expect(
    metrics.documentWidth,
    what + "：页面出现横向滚动（scrollWidth=" + metrics.documentWidth + "）",
  ).toBeLessThanOrEqual(metrics.viewportWidth + 1)
  expect(
    metrics.bodyWidth,
    what + "：body 出现横向滚动（scrollWidth=" + metrics.bodyWidth + "）",
  ).toBeLessThanOrEqual(metrics.viewportWidth + 1)
}

/** 读取徽标所在单元格的几何信息与单元格内每一段可见文字的边界 */
const readCellMetrics = async (
  badge: Locator,
): Promise<{
  cell: Rect
  badge: Rect
  texts: string[]
  textRects: Rect[]
}> => {
  return badge.evaluate((element) => {
    const cell = element.closest("td")
    if (!cell) throw new Error("徽标不在表格单元格内")
    const toRect = (value: DOMRect): Rect => ({
      left: value.left,
      top: value.top,
      right: value.right,
      bottom: value.bottom,
    })
    const texts: string[] = []
    const textRects: Rect[] = []
    const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = (node.textContent ?? "").replace(/\s+/g, " ").trim()
      if (!text) continue
      texts.push(text)
      const range = document.createRange()
      range.selectNodeContents(node)
      for (const item of Array.from(range.getClientRects())) {
        if (item.width > 0 && item.height > 0) textRects.push(toRect(item))
      }
    }
    return {
      cell: toRect(cell.getBoundingClientRect()),
      badge: toRect(element.getBoundingClientRect()),
      texts,
      textRects,
    }
  })
}

/**
 * 过期 ACTIVE 任务的截止时间列：
 * 日期与「已过期」徽标都留在本列内；状态列徽标可见、留在状态列内且不与截止时间内容相交。
 */
const expectExpiredDueInsideColumn = async (page: Page, what: string): Promise<void> => {
  const row = page.getByRole("row").filter({ hasText: "已过期" })
  await expect(row, what + "：应恰有一行过期任务").toHaveCount(1)
  const expiredBadge = row.getByText("已过期", { exact: true })
  const statusBadge = row.getByText("进行中", { exact: true })
  await expect(expiredBadge, what + "：已过期徽标应可见").toBeVisible()
  await expect(statusBadge, what + "：状态徽标应可见").toBeVisible()

  const due = await readCellMetrics(expiredBadge)
  const status = await readCellMetrics(statusBadge)

  // 截止时间列里应当同时量到日期文本和「已过期」文字，避免漏量其中一段
  expect(
    due.texts.some((text) => /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(text)),
    what + "：截止时间列内未找到完整日期文本，实际文字为 " + JSON.stringify(due.texts),
  ).toBe(true)
  expect(due.texts, what + "：截止时间列内未找到已过期徽标文字").toContain("已过期")

  expectWithin(due.badge, due.cell, what + "：已过期徽标应完整落在截止时间列内")
  for (const rect of due.textRects) {
    expectWithin(rect, due.cell, what + "：截止时间文字应完整落在截止时间列内")
  }

  // 两列相邻且不互相压盖
  expect(due.cell.right, what + "：截止时间列与状态列发生列重叠").toBeLessThanOrEqual(
    status.cell.left + 1,
  )
  expect(
    status.cell.left - due.cell.right,
    what + "：截止时间列与状态列未紧邻",
  ).toBeLessThanOrEqual(1)

  for (const rect of [due.badge, ...due.textRects]) {
    expect(
      overlaps(rect, status.badge),
      what + "：截止时间内容与状态徽标相交（" + JSON.stringify(rect) + "）",
    ).toBe(false)
  }

  expectWithin(status.badge, status.cell, what + "：状态徽标应完整落在状态列内")
  expect(
    Math.abs(centerY(status.badge) - centerY(status.cell)),
    what + "：状态徽标未在状态列内垂直居中",
  ).toBeLessThanOrEqual(2)
}

/** 1440 下：状态 tabs、对象筛选标签 + 下拉处于同一视觉行，控件纵向中心对齐且互不压盖 */
const expectToolbarOnSameRow = async (page: Page, what: string): Promise<void> => {
  const tabs = page.getByRole("tablist", { name: "任务状态" })
  const fieldLabel = page.getByText("对象筛选", { exact: true })
  const scope = page.getByTestId("task-scope")
  await expect(tabs, what + "：状态 tabs 应可见").toBeVisible()
  await expect(fieldLabel, what + "：对象筛选标签应可见").toBeVisible()
  await expect(scope, what + "：对象筛选下拉应可见").toBeVisible()

  const tabsBox = await boxOf(tabs, what + " 状态 tabs")
  const labelBox = await boxOf(fieldLabel, what + " 对象筛选标签")
  const scopeBox = await boxOf(scope, what + " 对象筛选下拉")

  const tolerance = 2
  expect(
    Math.abs(centerY(labelBox) - centerY(tabsBox)),
    what + "：对象筛选标签与状态 tabs 不在同一视觉行",
  ).toBeLessThanOrEqual(tolerance)
  expect(
    Math.abs(centerY(scopeBox) - centerY(tabsBox)),
    what + "：对象筛选下拉与状态 tabs 视觉中心未对齐",
  ).toBeLessThanOrEqual(tolerance)
  expect(
    Math.abs(centerY(labelBox) - centerY(scopeBox)),
    what + "：对象筛选标签与下拉视觉中心未对齐",
  ).toBeLessThanOrEqual(tolerance)

  // 标签不再单独悬在 tabs 上方：纵向范围落在 tabs 的高度之内
  expect(labelBox.top, what + "：对象筛选标签高于状态 tabs 顶边").toBeGreaterThanOrEqual(
    tabsBox.top - tolerance,
  )
  expect(labelBox.bottom, what + "：对象筛选标签低于状态 tabs 底边").toBeLessThanOrEqual(
    tabsBox.bottom + tolerance,
  )
  expect(scopeBox.top, what + "：对象筛选下拉高于状态 tabs 顶边").toBeGreaterThanOrEqual(
    tabsBox.top - tolerance,
  )
  expect(scopeBox.bottom, what + "：对象筛选下拉低于状态 tabs 底边").toBeLessThanOrEqual(
    tabsBox.bottom + tolerance,
  )

  expect(tabsBox.right, what + "：状态 tabs 与对象筛选标签横向重叠").toBeLessThanOrEqual(
    labelBox.left + tolerance,
  )
  expect(labelBox.right, what + "：对象筛选标签与下拉横向重叠").toBeLessThanOrEqual(
    scopeBox.left + tolerance,
  )
}

/** 390 下：工具条可换行，控件互不覆盖、都在视口内，页面无横向滚动 */
const expectMobileToolbarReflow = async (page: Page, what: string): Promise<void> => {
  await expectNoPageOverflow(page, what)
  const controls: Array<[string, Locator]> = [
    ["状态 tabs", page.getByRole("tablist", { name: "任务状态" })],
    ["对象筛选标签", page.getByText("对象筛选", { exact: true })],
    ["对象筛选下拉", page.getByTestId("task-scope")],
    ["数据同步时间", page.getByTestId("task-sync-at")],
  ]
  const viewportWidth = await page.evaluate(() => window.innerWidth)
  const boxes: Array<[string, Rect]> = []
  for (const [name, locator] of controls) {
    await expect(locator, what + "：" + name + " 应可见").toBeVisible()
    const box = await boxOf(locator, what + " " + name)
    expect(box.left, what + "：" + name + " 越出视口左侧").toBeGreaterThanOrEqual(-1)
    expect(box.right, what + "：" + name + " 越出视口右侧").toBeLessThanOrEqual(viewportWidth + 1)
    boxes.push([name, box])
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      expect(
        overlaps(boxes[i][1], boxes[j][1]),
        what + "：" + boxes[i][0] + " 与 " + boxes[j][0] + " 重叠",
      ).toBe(false)
    }
  }
}

/** 共享工具条上的字段：标签在控件上方，且不出现页面级横向滚动 */
const expectFieldLabelAboveControl = async (
  page: Page,
  controlTestId: string,
  labelText: string,
  what: string,
): Promise<void> => {
  const control = page.getByTestId(controlTestId)
  const field = page.locator("label").filter({ has: control })
  const labelNode = field.getByText(labelText, { exact: true })
  await expect(control, what + "：" + labelText + " 控件应可见").toBeVisible()
  await expect(labelNode, what + "：" + labelText + " 标签应可见").toBeVisible()
  const controlBox = await boxOf(control, what + " " + labelText + " 控件")
  const labelBox = await boxOf(labelNode, what + " " + labelText + " 标签")
  expect(
    labelBox.bottom,
    what + "：" + labelText + " 标签应保持在控件上方（标签在上布局被破坏）",
  ).toBeLessThanOrEqual(controlBox.top + 1)
}

/** 排行榜工具栏：字段标签在控件左侧，且两者纵向中心对齐（不再使用标签在上布局）。 */
const expectFieldLabelInlineWithControl = async (
  page: Page,
  controlTestId: string,
  labelText: string,
  what: string,
): Promise<void> => {
  const control = page.getByTestId(controlTestId)
  const field = page.locator("label").filter({ has: control })
  const labelNode = field.getByText(labelText, { exact: true })
  await expect(control, what + "：" + labelText + " 控件应可见").toBeVisible()
  await expect(labelNode, what + "：" + labelText + " 标签应可见").toBeVisible()
  const controlBox = await boxOf(control, what + " " + labelText + " 控件")
  const labelBox = await boxOf(labelNode, what + " " + labelText + " 标签")
  expect(
    labelBox.right,
    what + "：" + labelText + " 标签应在控件左侧（同行布局被破坏）",
  ).toBeLessThanOrEqual(controlBox.left + 1)
  const labelCenter = (labelBox.top + labelBox.bottom) / 2
  const controlCenter = (controlBox.top + controlBox.bottom) / 2
  expect(
    Math.abs(labelCenter - controlCenter),
    what + "：" + labelText + " 标签应与控件纵向居中",
  ).toBeLessThanOrEqual(3)
}

for (const theme of VISUAL_THEMES) {
  for (const shared of SHARED_FIELD_CASES) {
    test(
      "共享工具条 · " + theme + " · " + shared.pageName + " 字段保持标签在上",
      async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 })
        await openVisualRoute(page, shared.route, theme)
        await settle(page)
        const desktop = label(theme, "1440", shared.pageName)
        await expectNoPageOverflow(page, desktop)
        for (const [controlTestId, labelText] of shared.fields) {
          await expectFieldLabelAboveControl(page, controlTestId, labelText, desktop)
        }

        await page.setViewportSize({ width: 390, height: 844 })
        await settle(page)
        const mobile = label(theme, "390", shared.pageName)
        await expectNoPageOverflow(page, mobile)
        for (const [controlTestId, labelText] of shared.fields) {
          await expectFieldLabelAboveControl(page, controlTestId, labelText, mobile)
        }
      },
    )
  }
}

for (const theme of VISUAL_THEMES) {
  test("排行榜工具条 · " + theme + " · 范围与周期标签和下拉同行", async ({ page }) => {
    await openVisualRoute(page, visualRoute("rank"), theme)
    for (const [width, height, viewport] of [
      [1440, 900, "1440"],
      [390, 844, "390"],
    ] as const) {
      await page.setViewportSize({ width, height })
      await settle(page)
      const what = label(theme, viewport, "排行榜")
      await expectNoPageOverflow(page, what)
      await expectFieldLabelInlineWithControl(page, "rank-scope", "范围", what)
      await expectFieldLabelInlineWithControl(page, "rank-period", "周期", what)
    }
  })
}

for (const theme of VISUAL_THEMES) {
  test("任务列表 · " + theme + " · 过期截止时间不越列、工具条对齐、390 换行", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openVisualRoute(page, TASKS_ROUTE, theme)
    await settle(page)

    const desktop = label(theme, "1440", "任务列表")
    await expectNoPageOverflow(page, desktop)
    await expectToolbarOnSameRow(page, desktop)
    await expectExpiredDueInsideColumn(page, desktop)
    await expect(
      page.getByRole("columnheader", { name: "标题" }),
      desktop + "：长标题列应保留可见宽度",
    ).toBeVisible()

    await page.setViewportSize({ width: 1024, height: 768 })
    await settle(page)
    const laptop = label(theme, "1024", "任务列表")
    await expectNoPageOverflow(page, laptop)
    await expectExpiredDueInsideColumn(page, laptop)
    await expect(
      page.getByRole("columnheader", { name: "标题" }),
      laptop + "：1024 下长标题列不应被挤掉",
    ).toBeVisible()

    await page.setViewportSize({ width: 390, height: 844 })
    await settle(page)
    await expectMobileToolbarReflow(page, label(theme, "390", "任务列表"))
  })

  test("后台任务管理 · " + theme + " · 过期截止时间不越列", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openVisualRoute(page, ADMIN_TASKS_ROUTE, theme)
    await settle(page)

    const desktop = label(theme, "1440", "后台任务管理")
    await expectNoPageOverflow(page, desktop)
    await expectExpiredDueInsideColumn(page, desktop)
    await expect(
      page.getByRole("columnheader", { name: "标题" }),
      desktop + "：长标题列应保留可见宽度",
    ).toBeVisible()

    await page.setViewportSize({ width: 1024, height: 768 })
    await settle(page)
    const laptop = label(theme, "1024", "后台任务管理")
    await expectNoPageOverflow(page, laptop)
    await expectExpiredDueInsideColumn(page, laptop)
    await expect(
      page.getByRole("columnheader", { name: "截止时间" }),
      laptop + "：截止时间列应可见",
    ).toBeVisible()

    await page.setViewportSize({ width: 390, height: 844 })
    await settle(page)
    await expectNoPageOverflow(page, label(theme, "390", "后台任务管理"))
  })
}
