import { expect, type Locator, type Page } from "@playwright/test"
import { VISUAL_ROUTES, openVisualRoute } from "./mocks"

/** 首页验收几何回归共用：固定时钟 2026-12-09（当前年 2026，非闰年 53 周，去年 2025）。 */
export const CURRENT_YEAR = 2026
export const PREVIOUS_YEAR = 2025
const homeRoute = VISUAL_ROUTES.find((route) => route.name === "home")
if (!homeRoute) throw new Error("missing home visual route")

export const openHome = async (page: Page, width: number, height = 900): Promise<void> => {
  await page.setViewportSize({ width, height })
  await openVisualRoute(page, homeRoute, "light")
  await expect(page.getByTestId("home-heatmap-grid")).toBeVisible()
}

export const columnCount = async (page: Page, testId: string): Promise<number> =>
  page
    .getByTestId(testId)
    .evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(/\s+/).filter(Boolean).length)

export const translateYOf = (target: Locator): Promise<number> =>
  target.evaluate((el) => {
    const raw = getComputedStyle(el).transform
    if (!raw || raw === "none") return 0
    return new DOMMatrixReadOnly(raw).m42
  })

export const pageOverflow = (page: Page) =>
  page.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    inner: window.innerWidth,
  }))

/** 读取首页热力图等级格子（2026-01-03 l1 / 01-02 l2 / 01-04 l3 / 01-09 l4）与空格的 computed style。 */
export const readHomeHeatmapStyles = (page: Page) =>
  page.evaluate(() => {
    const read = (date: string) => {
      const el = document.querySelector('[data-date="' + date + '"]') as HTMLElement
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      return {
        background: style.backgroundColor,
        radius: parseFloat(style.borderTopLeftRadius),
        paddingTop: parseFloat(style.paddingTop),
        borderTop: parseFloat(style.borderTopWidth),
        width: rect.width,
        height: rect.height,
      }
    }
    const root = document.querySelector('[data-testid="home-heatmap"]') as HTMLElement
    return {
      card: getComputedStyle(root).backgroundColor,
      empty: read("2026-01-01"),
      l1: read("2026-01-03"),
      l2: read("2026-01-02"),
      l3: read("2026-01-04"),
      l4: read("2026-01-09"),
    }
  })
