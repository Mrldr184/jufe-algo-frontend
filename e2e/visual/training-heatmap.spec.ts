import { expect, test, type Page } from "@playwright/test"
import { VISUAL_ROUTES, openVisualRoute } from "./mocks"

/**
 * 训练页专属几何/交互回归：训练页热力图是 v3.12 的共享基线（.heat-card 方格 +
 * .heat-side 信息栏，无交互读数；周几标签属于首页年度热力图），这里按基线 DOM 验证。
 * 固定时钟 2026-12-09：当前年 2026（非闰年，53 周 × 7 = 371 格）。
 */
const trainingRoute = VISUAL_ROUTES.find((route) => route.name === "training")
if (!trainingRoute) throw new Error("missing training visual route")

const openTraining = async (page: Page, width: number, height = 900): Promise<void> => {
  await page.setViewportSize({ width, height })
  await openVisualRoute(page, trainingRoute, "light")
  await expect(page.locator('[data-testid="stats-heatmap"] .heat')).toBeVisible()
}

const pageOverflow = (page: Page) =>
  page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    inner: window.innerWidth,
  }))

const expectPageNoHorizontalScroll = async (page: Page, label: string): Promise<void> => {
  const overflow = await pageOverflow(page)
  expect(overflow.doc, label + " 页面 scrollWidth").toBeLessThanOrEqual(overflow.inner + 1)
  expect(overflow.body, label + " body scrollWidth").toBeLessThanOrEqual(overflow.inner + 1)
}

test("训练页热力图 1440：v3.12 基线 53×7/371 格、12 个月标签、整卡内且不横滚", async ({ page }) => {
  await openTraining(page, 1440)
  await expectPageNoHorizontalScroll(page, "1440")
  const geo = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="stats-heatmap"]') as HTMLElement
    const heatCard = card.querySelector(".heat-card") as HTMLElement
    const scroll = card.querySelector(".heat-scroll") as HTMLElement
    const heat = card.querySelector(".heat") as HTMLElement
    const cells = Array.from(heat.querySelectorAll<HTMLElement>("i"))
    const rects = cells.map((cell) => cell.getBoundingClientRect())
    const months = Array.from(card.querySelectorAll<HTMLElement>(".months span")).map(
      (el) => el.textContent?.trim() ?? "",
    )
    const sideText = (card.querySelector(".heat-side")?.textContent ?? "").replace(/\s+/g, " ")
    const cardRect = card.getBoundingClientRect()
    const heatCardRect = heatCard.getBoundingClientRect()
    const heatRect = heat.getBoundingClientRect()
    const firstTitle =
      cells
        .find((cell) => cell.getAttribute("title")?.startsWith("2026-01-01"))
        ?.getAttribute("title") ?? ""
    return {
      count: cells.length,
      columns: new Set(rects.map((rect) => Math.round(rect.left))).size,
      rows: new Set(rects.map((rect) => Math.round(rect.top))).size,
      cellWidth: rects[0]?.width ?? 0,
      cellHeight: rects[0]?.height ?? 0,
      cardLeft: cardRect.left,
      cardRight: cardRect.right,
      cardBottom: cardRect.bottom,
      heatCardLeft: heatCardRect.left,
      heatCardRight: heatCardRect.right,
      heatLeft: heatRect.left,
      heatRight: heatRect.right,
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      months,
      sideText,
      firstTitle,
      viewportHeight: window.innerHeight,
    }
  })
  expect(geo.count).toBe(53 * 7)
  expect(geo.columns).toBe(53)
  expect(geo.rows).toBe(7)
  expect(Math.abs(geo.cellWidth - geo.cellHeight)).toBeLessThanOrEqual(1.5)
  expect(geo.heatLeft).toBeGreaterThanOrEqual(geo.cardLeft - 1)
  expect(geo.heatRight).toBeLessThanOrEqual(geo.cardRight + 1)
  expect(geo.heatCardLeft).toBeGreaterThanOrEqual(geo.cardLeft - 1)
  expect(geo.heatCardRight).toBeLessThanOrEqual(geo.cardRight + 1)
  expect(geo.cardLeft).toBeGreaterThanOrEqual(-1)
  expect(geo.cardRight).toBeLessThanOrEqual(1441)
  expect(geo.scrollWidth).toBeLessThanOrEqual(geo.clientWidth + 1)
  expect(geo.months).toHaveLength(12)
  expect(geo.months[0]).toBe("1月")
  expect(geo.months[11]).toBe("12月")
  expect(geo.sideText).toContain("活跃")
  expect(geo.sideText).toContain("最长连续")
  expect(geo.firstTitle).toMatch(/^2026-01-01 · \d+ 次提交$/)
  expect(geo.cardBottom).toBeLessThanOrEqual(geo.viewportHeight + 1)

  const region = page.locator('[data-testid="stats-heatmap"] .heat-scroll')
  await expect(region).toHaveAttribute("tabindex", "0")
  await expect(region).toHaveAttribute("aria-label", /热力图/)
  const cell = page.locator('[data-testid="stats-heatmap"] .heat i[title^="2026-01-01"]')
  await expect(cell).toHaveAttribute("title", /^2026-01-01 · \d+ 次提交$/)
  await cell.hover()
  const cellBox = await cell.boundingBox()
  expect(cellBox).not.toBeNull()
  expect(cellBox!.x).toBeGreaterThanOrEqual(0)
  expect(cellBox!.x + cellBox!.width).toBeLessThanOrEqual(1441)
  expect(cellBox!.y).toBeGreaterThanOrEqual(0)
  expect(cellBox!.y + cellBox!.height).toBeLessThanOrEqual(901)
  await region.focus()
  expect(
    await page.evaluate(
      () => document.activeElement?.getAttribute("role") ?? document.activeElement?.tagName,
    ),
  ).toBe("region")
  const regionBox = await region.boundingBox()
  expect(regionBox).not.toBeNull()
  expect(regionBox!.x).toBeGreaterThanOrEqual(0)
  expect(regionBox!.x + regionBox!.width).toBeLessThanOrEqual(1441)
})

test("训练页热力图 390：只在热力图区内部横向滚动，页面与卡片都不越出视口", async ({ page }) => {
  await openTraining(page, 390, 844)
  await expectPageNoHorizontalScroll(page, "390")
  const geo = await page.evaluate(() => {
    const card = document.querySelector('[data-testid="stats-heatmap"]') as HTMLElement
    const scroll = card.querySelector(".heat-scroll") as HTMLElement
    const cells = Array.from(card.querySelectorAll<HTMLElement>(".heat i"))
    const side = card.querySelector(".heat-side") as HTMLElement
    const cardRect = card.getBoundingClientRect()
    const scrollRect = scroll.getBoundingClientRect()
    const sideRect = side.getBoundingClientRect()
    return {
      count: cells.length,
      overflowX: getComputedStyle(scroll).overflowX,
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      cardLeft: cardRect.left,
      cardRight: cardRect.right,
      scrollLeft: scrollRect.left,
      scrollRight: scrollRect.right,
      sideLeft: sideRect.left,
      sideRight: sideRect.right,
      innerWidth: window.innerWidth,
    }
  })
  expect(geo.count).toBe(53 * 7)
  expect(["auto", "scroll"]).toContain(geo.overflowX)
  expect(geo.scrollWidth).toBeGreaterThan(geo.clientWidth)
  expect(geo.cardLeft).toBeGreaterThanOrEqual(-1)
  expect(geo.cardRight).toBeLessThanOrEqual(geo.innerWidth + 1)
  expect(geo.scrollLeft).toBeGreaterThanOrEqual(geo.cardLeft - 1)
  expect(geo.scrollRight).toBeLessThanOrEqual(geo.cardRight + 1)
  expect(geo.sideLeft).toBeGreaterThanOrEqual(-1)
  expect(geo.sideRight).toBeLessThanOrEqual(391)

  const scrolled = await page.evaluate(() => {
    const scroll = document.querySelector(
      '[data-testid="stats-heatmap"] .heat-scroll',
    ) as HTMLElement
    scroll.scrollLeft = scroll.scrollWidth
    return {
      left: scroll.scrollLeft,
      doc: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      inner: window.innerWidth,
    }
  })
  expect(scrolled.left).toBeGreaterThan(0)
  expect(scrolled.doc).toBeLessThanOrEqual(scrolled.inner + 1)
  expect(scrolled.body).toBeLessThanOrEqual(scrolled.inner + 1)

  const cell = page.locator('[data-testid="stats-heatmap"] .heat i[title^="2026-12-09"]')
  await expect(cell).toHaveAttribute("title", /^2026-12-09 · \d+ 次提交$/)
  await cell.hover()
  const cellBox = await cell.boundingBox()
  expect(cellBox).not.toBeNull()
  expect(cellBox!.x).toBeGreaterThanOrEqual(-1)
  expect(cellBox!.x + cellBox!.width).toBeLessThanOrEqual(391)
  expect(cellBox!.y).toBeGreaterThanOrEqual(-1)
  expect(cellBox!.y + cellBox!.height).toBeLessThanOrEqual(845)
  const region = page.locator('[data-testid="stats-heatmap"] .heat-scroll')
  await region.focus()
  await region.scrollIntoViewIfNeeded()
  const regionBox = await region.boundingBox()
  expect(regionBox).not.toBeNull()
  expect(regionBox!.x).toBeGreaterThanOrEqual(-1)
  expect(regionBox!.x + regionBox!.width).toBeLessThanOrEqual(391)
})

test("训练页热力图切换 AC / 提交：按钮高亮、文案与格子口径一致", async ({ page }) => {
  await openTraining(page, 1440)
  await page.getByTestId("heatmap-mode-ac").click()
  await expect(page.getByTestId("heatmap-mode-ac")).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByTestId("stats-heatmap")).toContainText("按每日 AC 题数")
  await expect(
    page.locator('[data-testid="stats-heatmap"] .heat i[title^="2026-01-01"]'),
  ).toHaveAttribute("title", /次AC$/)
  await page.getByTestId("heatmap-mode-submit").click()
  await expect(page.getByTestId("heatmap-mode-submit")).toHaveAttribute("aria-pressed", "true")
  await expect(page.getByTestId("stats-heatmap")).toContainText("按每日提交次数")
  await expect(
    page.locator('[data-testid="stats-heatmap"] .heat i[title^="2026-01-01"]'),
  ).toHaveAttribute("title", /次提交$/)
})
