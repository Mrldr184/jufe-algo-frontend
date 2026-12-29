import { expect, test } from "@playwright/test"
import {
  CURRENT_YEAR,
  PREVIOUS_YEAR,
  columnCount,
  openHome,
  pageOverflow,
  readHomeHeatmapStyles,
  translateYOf,
} from "./home-helpers"

/**
 * 首页验收回归：六卡栅格、hover/键盘在 AC 与提交口径间切换且几何不抖、
 * 减少动态偏好下仍可切换；年度热力图 53×7；窄屏只让热力图内部滚动、
 * 读数的视口/卡片边界，以及热力图格子的 computed style。
 */
test("宽屏六卡一排：hover 切到提交口径且几何不抖，键盘聚焦同效，减少动态偏好仍可切换", async ({
  page,
}) => {
  await openHome(page, 1440)
  const cards = page.locator('[data-testid="home-dashboard-metrics"] [data-card]')
  await expect(cards).toHaveCount(6)
  expect(await columnCount(page, "home-dashboard-metrics")).toBe(6)

  const boxes = await cards.evaluateAll((els) =>
    els.map((el) => {
      const rect = el.getBoundingClientRect()
      return {
        top: Math.round(rect.top),
        left: Math.round(rect.left),
        right: Math.round(rect.right),
      }
    }),
  )
  expect(new Set(boxes.map((box) => box.top)).size).toBe(1)
  for (let index = 1; index < boxes.length; index += 1) {
    expect(boxes[index].left).toBeGreaterThan(boxes[index - 1].left)
  }
  const gridBox = await page.getByTestId("home-dashboard-metrics").boundingBox()
  expect(gridBox).not.toBeNull()
  expect(boxes[5].right).toBeLessThanOrEqual(gridBox!.x + gridBox!.width + 1)

  const first = cards.first()
  const value = page.getByTestId("dashboard-career-ac")
  const geometry = () =>
    first.evaluate((el) => {
      const rect = el.getBoundingClientRect()
      return {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        transform: getComputedStyle(el).transform,
      }
    })
  const expectNoShift = (
    before: Awaited<ReturnType<typeof geometry>>,
    after: Awaited<ReturnType<typeof geometry>>,
  ): void => {
    expect(before.transform).toBe("none")
    expect(after.transform).toBe("none")
    expect(Math.abs(after.left - before.left)).toBeLessThan(0.5)
    expect(Math.abs(after.top - before.top)).toBeLessThan(0.5)
    expect(Math.abs(after.width - before.width)).toBeLessThan(0.5)
    expect(Math.abs(after.height - before.height)).toBeLessThan(0.5)
  }

  await expect(first).toHaveAttribute("data-showing", "ac")
  await expect(first).toHaveAttribute("aria-pressed", "false")
  await expect(value).toHaveText("712")
  expect(await translateYOf(first)).toBe(0)
  const base = await geometry()

  await first.hover()
  await expect(first).toHaveAttribute("data-showing", "submits")
  await expect(first).toHaveAttribute("aria-pressed", "true")
  await expect(value).toHaveText("1,024")
  await expect(first).toContainText("累计提交次数")
  expectNoShift(base, await geometry())

  // 减少动态偏好：不位移、不缩放，但悬停仍能切到提交口径
  await page.emulateMedia({ reducedMotion: "reduce" })
  const reducedSeconds = await first.evaluate((el) =>
    Math.max(
      ...getComputedStyle(el)
        .transitionDuration.split(",")
        .map((part) => {
          const value = part.trim()
          return value.endsWith("ms") ? parseFloat(value) / 1000 : parseFloat(value)
        }),
    ),
  )
  expect(reducedSeconds).toBeLessThanOrEqual(0.001)
  await page.mouse.move(0, 0)
  await expect(first).toHaveAttribute("data-showing", "ac")
  await first.hover()
  await expect(first).toHaveAttribute("data-showing", "submits")
  await expect(value).toHaveText("1,024")
  expectNoShift(base, await geometry())

  await page.emulateMedia({ reducedMotion: "no-preference" })
  await page.mouse.move(0, 0)
  await expect(first).toHaveAttribute("data-showing", "ac")

  let keyboardFocus = false
  for (let step = 0; step < 80 && !keyboardFocus; step += 1) {
    await page.keyboard.press("Tab")
    keyboardFocus = await page.evaluate(
      () =>
        document.activeElement?.matches('[data-testid="home-dashboard-metrics"] [data-card]') ??
        false,
    )
  }
  expect(keyboardFocus, "Tab 应能到达可切换的数据卡").toBe(true)
  const focused = page.locator('[data-testid="home-dashboard-metrics"] [data-card]:focus')
  await expect(focused).toHaveAttribute("data-card", "career-ac")
  await expect(focused).toHaveAttribute("data-showing", "submits")
  await expect(value).toHaveText("1,024")
  expect(await focused.evaluate((el) => getComputedStyle(el).transform)).toBe("none")
})

test("桌面年度热力图：53 周 × 7 天完整显示，标签对齐，卡在视口内且不压排行榜", async ({ page }) => {
  await openHome(page, 1440)
  expect((await pageOverflow(page)).doc).toBeLessThanOrEqual(1441)

  const geo = await page.evaluate(() => {
    const root = document.querySelector('[data-testid="home-heatmap"]') as HTMLElement
    const grid = document.querySelector('[data-testid="home-heatmap-grid"]') as HTMLElement
    const scroll = document.querySelector('[data-testid="home-heatmap-scroll"]') as HTMLElement
    const ranking = document.querySelector('[data-testid="home-ranking"]')
    const cells = Array.from(grid.querySelectorAll<HTMLElement>("[data-date]"))
    const rects = cells.map((cell) => cell.getBoundingClientRect())
    const months = Array.from(
      root.querySelectorAll<HTMLElement>('[data-testid="home-heatmap-month"]'),
    ).map((el) => {
      const rect = el.getBoundingClientRect()
      return { text: el.textContent?.trim() ?? "", left: rect.left, right: rect.right }
    })
    const weekdays = Array.from(
      root.querySelectorAll<HTMLElement>('[data-testid="home-heatmap-weekday"]'),
    ).map((el) => el.textContent?.trim() ?? "")
    const rootRect = root.getBoundingClientRect()
    const gridRect = grid.getBoundingClientRect()
    return {
      root: { left: rootRect.left, right: rootRect.right, bottom: rootRect.bottom },
      grid: { left: gridRect.left, right: gridRect.right },
      rankingLeft: ranking ? ranking.getBoundingClientRect().left : null,
      childCount: grid.children.length,
      datedCount: cells.length,
      columns: new Set(rects.map((rect) => Math.round(rect.left))).size,
      rows: new Set(rects.map((rect) => Math.round(rect.top))).size,
      minLeft: Math.min(...rects.map((rect) => rect.left)),
      maxRight: Math.max(...rects.map((rect) => rect.right)),
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      months,
      weekdays,
      viewportHeight: window.innerHeight,
    }
  })
  expect(geo.childCount).toBe(53 * 7)
  expect(geo.datedCount).toBe(365)
  expect(geo.columns).toBe(53)
  expect(geo.rows).toBe(7)
  expect(geo.grid.left).toBeGreaterThanOrEqual(geo.root.left - 1)
  expect(geo.grid.right).toBeLessThanOrEqual(geo.root.right + 1)
  expect(geo.minLeft).toBeGreaterThanOrEqual(geo.root.left - 1)
  expect(geo.maxRight).toBeLessThanOrEqual(geo.root.right + 1)
  expect(geo.scrollWidth).toBeLessThanOrEqual(geo.clientWidth + 1)
  expect(geo.root.bottom).toBeLessThanOrEqual(geo.viewportHeight)
  expect(geo.rankingLeft).not.toBeNull()
  expect(geo.root.right).toBeLessThanOrEqual(geo.rankingLeft! + 0.5)
  expect(geo.weekdays).toEqual(["周一", "周三", "周五"])
  expect(geo.months).toHaveLength(12)
  expect(geo.months[0].text).toBe("1月")
  expect(geo.months[11].text).toBe("12月")
  for (const [index, month] of geo.months.entries()) {
    expect(month.left).toBeGreaterThanOrEqual(geo.grid.left - 1)
    expect(month.right).toBeLessThanOrEqual(geo.root.right + 1)
    if (index > 0) expect(month.left).toBeGreaterThanOrEqual(geo.months[index - 1].right - 1)
  }

  const cell = page.locator('[data-date="2026-01-05"]')
  await expect(cell).toHaveAttribute("title", /2026-01-05/)
  await cell.hover()
  await expect(page.getByTestId("heatmap-readout")).toContainText("2026-01-05")
  await expect(page.getByTestId("heatmap-readout")).toContainText("3 次提交")
  const readoutBox = await page.getByTestId("heatmap-readout").boundingBox()
  expect(readoutBox).not.toBeNull()
  expect(readoutBox!.x).toBeGreaterThanOrEqual(0)
  expect(readoutBox!.x + readoutBox!.width).toBeLessThanOrEqual(1441)
  expect(readoutBox!.x + readoutBox!.width).toBeLessThanOrEqual(geo.root.right + 1)

  await page.locator('[data-date="2026-01-08"]').focus()
  await expect(page.getByTestId("heatmap-readout")).toContainText("2 次提交")
  await page.keyboard.press("ArrowRight")
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-date")))
    .toBe("2026-01-15")
  await expect(page.getByTestId("heatmap-readout")).toContainText("2026-01-15")
  await expect(page.getByTestId("heatmap-readout")).toContainText("1 次提交")
})

test("年度热力图可切换去年与 AC 口径：每日明细不可用时不显示负数", async ({ page }) => {
  await openHome(page, 1440)
  await page.getByTestId("heatmap-year-" + PREVIOUS_YEAR).click()
  await expect(page.locator('[data-date="' + PREVIOUS_YEAR + '-01-01"]')).toBeVisible()
  await expect(page.locator('[data-date="' + CURRENT_YEAR + '-01-01"]')).toHaveCount(0)
  await expect(page.getByTestId("heatmap-year-" + PREVIOUS_YEAR)).toHaveAttribute(
    "aria-pressed",
    "true",
  )
  await page.getByTestId("heatmap-mode-ac").click()
  await expect(page.getByTestId("heatmap-aggregate-note")).toContainText("仅汇总")
  const cell = page.locator('[data-date="' + PREVIOUS_YEAR + '-01-01"]')
  await cell.hover()
  await expect(page.getByTestId("heatmap-readout")).toContainText("明细不可用")
  await expect(page.getByTestId("home-heatmap")).not.toContainText("-1")
})

test("热力图格子不被旧按钮 reset 覆盖：等比 3px 圆角、l1-l4 色阶互异、不可用斜纹可见", async ({
  page,
}) => {
  await openHome(page, 1440)
  const styles = await readHomeHeatmapStyles(page)
  const levels = [styles.l1, styles.l2, styles.l3, styles.l4]
  expect(new Set(levels.map((level) => level.background)).size).toBe(4)
  for (const level of levels) {
    expect(level.background).not.toBe(styles.empty.background)
    expect(level.background).not.toBe(styles.card)
    expect(level.radius).toBeCloseTo(3, 1)
    expect(level.paddingTop).toBe(0)
    expect(level.borderTop).toBe(0)
    expect(Math.abs(level.width - level.height)).toBeLessThan(1.5)
    expect(level.height).toBeLessThan(24)
  }
  expect(styles.empty.background).not.toBe(styles.card)

  const l1 = page.locator('[data-date="2026-01-03"]')
  await l1.hover()
  await expect.poll(() => l1.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset")
  await page.locator('[data-date="2026-01-08"]').focus()
  await page.keyboard.press("ArrowRight")
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.getAttribute("data-date")))
    .toBe("2026-01-15")
  const focusShadow = await page.evaluate(() => {
    const el = document.activeElement as HTMLElement
    return getComputedStyle(el).boxShadow
  })
  expect(focusShadow).toContain("inset")

  await page.getByTestId("heatmap-mode-ac").click()
  const unavailable = page.locator('[data-date="2026-01-01"]')
  await expect
    .poll(() => unavailable.evaluate((el) => getComputedStyle(el).backgroundImage))
    .toContain("gradient")
  await expect(unavailable).toHaveAttribute("aria-label", /明细不可用/)
  expect(await unavailable.evaluate((el) => getComputedStyle(el).boxShadow)).toContain("inset")
})

test("响应式六卡：宽屏六列，中宽三列，小屏两列/一列，页面始终不横向滚动", async ({ page }) => {
  const cases = [
    { width: 1440, columns: 6 },
    { width: 1024, columns: 3 },
    { width: 600, columns: 2 },
    { width: 390, columns: 1 },
  ]
  for (const item of cases) {
    await openHome(page, item.width)
    expect(await columnCount(page, "home-dashboard-metrics"), item.width + "px 列数").toBe(
      item.columns,
    )
    const overflow = await pageOverflow(page)
    expect(overflow.doc, item.width + "px 页面 scrollWidth").toBeLessThanOrEqual(overflow.inner + 1)
    expect(overflow.body, item.width + "px body scrollWidth").toBeLessThanOrEqual(
      overflow.inner + 1,
    )
    const card = await page.getByTestId("home-heatmap").boundingBox()
    expect(card).not.toBeNull()
    expect(card!.x).toBeGreaterThanOrEqual(-1)
    expect(card!.x + card!.width).toBeLessThanOrEqual(item.width + 1)
  }
})

test("窄屏只在热力图内部横向滚动，卡片与读数都不越出视口", async ({ page }) => {
  await openHome(page, 390, 844)
  const initial = await page.evaluate(() => {
    const scroll = document.querySelector('[data-testid="home-heatmap-scroll"]') as HTMLElement
    const root = document.querySelector('[data-testid="home-heatmap"]') as HTMLElement
    return {
      overflowX: getComputedStyle(scroll).overflowX,
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      rootLeft: root.getBoundingClientRect().left,
      rootRight: root.getBoundingClientRect().right,
      scrollLeft: scroll.getBoundingClientRect().left,
      scrollRight: scroll.getBoundingClientRect().right,
      innerWidth: window.innerWidth,
    }
  })
  expect(["auto", "scroll"]).toContain(initial.overflowX)
  expect(initial.scrollWidth).toBeGreaterThan(initial.clientWidth)
  expect(initial.rootLeft).toBeGreaterThanOrEqual(-1)
  expect(initial.rootRight).toBeLessThanOrEqual(initial.innerWidth + 1)
  expect(initial.scrollLeft).toBeGreaterThanOrEqual(initial.rootLeft - 1)
  expect(initial.scrollRight).toBeLessThanOrEqual(initial.rootRight + 1)

  const scrolled = await page.evaluate(() => {
    const scroll = document.querySelector('[data-testid="home-heatmap-scroll"]') as HTMLElement
    scroll.scrollLeft = scroll.scrollWidth
    return {
      left: scroll.scrollLeft,
      doc: document.documentElement.scrollWidth,
      inner: window.innerWidth,
    }
  })
  expect(scrolled.left).toBeGreaterThan(0)
  expect(scrolled.doc).toBeLessThanOrEqual(scrolled.inner + 1)

  const last = page.locator('[data-date="2026-12-31"]')
  await expect(last).toHaveAttribute("title", /2026-12-31/)
  await last.hover()
  await expect(page.getByTestId("heatmap-readout")).toContainText("2026-12-31")
  await page.getByTestId("heatmap-readout").scrollIntoViewIfNeeded()
  const readout = await page.getByTestId("heatmap-readout").boundingBox()
  expect(readout).not.toBeNull()
  expect(readout!.x).toBeGreaterThanOrEqual(0)
  expect(readout!.x + readout!.width).toBeLessThanOrEqual(391)
  expect(readout!.y).toBeGreaterThanOrEqual(0)
  expect(readout!.y + readout!.height).toBeLessThanOrEqual(845)
  const overflow = await pageOverflow(page)
  expect(overflow.doc).toBeLessThanOrEqual(overflow.inner + 1)
  expect(overflow.body).toBeLessThanOrEqual(overflow.inner + 1)
})
