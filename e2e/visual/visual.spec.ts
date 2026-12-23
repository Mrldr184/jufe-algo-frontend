import { expect, test } from "@playwright/test"
import { VISUAL_ROUTES, VISUAL_THEMES, openVisualRoute, type VisualTheme } from "./mocks"

/**
 * W6-02/W6-03：三主题 × 1440/390 的页面级溢出与异常回归。
 *
 * 只跑行为断言（页面级横向滚动、宽内容容器越界、pageerror、5xx），不做像素截图比对，
 * 也不生成任何基线（基线与「只锁行为」冲突，已退化为纯溢出/异常 + axe 口径）。
 */
const THEMES: VisualTheme[] = [...VISUAL_THEMES]

/**
 * 宽内容容器：表格 / 热力图等必须在卡内滚动，不能把页面撑宽。
 * 这里用语义容器（AppTable 的 table-scroll、布局关键区与图表 testid）替代原来的 .card class 选择器。
 */
const OVERFLOW_TARGETS = [
  '[data-testid="table-scroll"]',
  '[data-testid="layout-card"]',
  '[data-testid="home-cards"]',
  '[data-testid="home-heatmap"]',
  '[data-testid="home-heatmap-scroll"]',
  '[data-testid="stats-heatmap"]',
].join(", ")

for (const route of VISUAL_ROUTES) {
  for (const theme of THEMES) {
    test(route.name + " · " + theme + " · 溢出与异常断言", async ({ page }, testInfo) => {
      // 未捕获异常说明 fixture 形状或页面渲染有问题：不能只靠截图掩盖。
      const pageErrors: string[] = []
      page.on("pageerror", (error) => pageErrors.push(error.message))

      const serverErrors: string[] = []
      page.on("response", (response) => {
        if (!response.url().includes("/api/")) return
        if (response.status() < 500) return
        serverErrors.push(response.status() + " " + response.url())
      })

      await openVisualRoute(page, route, theme)

      // --- 1) 页面级横向溢出（W6-03 的硬断言） ---
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
        innerWidth: window.innerWidth,
      }))
      const label = route.name + " / " + theme + " / " + testInfo.project.name
      expect(
        metrics.scrollWidth,
        label +
          "：页面出现横向滚动（scrollWidth=" +
          metrics.scrollWidth +
          " > innerWidth=" +
          metrics.innerWidth +
          "）",
      ).toBeLessThanOrEqual(metrics.innerWidth + 1)
      expect(
        metrics.bodyScrollWidth,
        label + "：body 出现横向滚动（bodyScrollWidth=" + metrics.bodyScrollWidth + "）",
      ).toBeLessThanOrEqual(metrics.innerWidth + 1)

      // --- 2) 宽内容容器不越出视口（超宽内容只能在容器内滚动） ---
      const overflowing = await page.evaluate((selector) => {
        return Array.from(document.querySelectorAll(selector))
          .map((element) => {
            const rect = element.getBoundingClientRect()
            return {
              testId: element.getAttribute("data-testid") ?? "",
              role: element.getAttribute("role") ?? "",
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
            }
          })
          .filter(
            (rect) => rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1),
          )
      }, OVERFLOW_TARGETS)
      expect(
        overflowing,
        label +
          "：以下宽内容容器越出视口（应改为容器内滚动或长文本省略）：" +
          JSON.stringify(overflowing),
      ).toEqual([])

      expect(pageErrors, label + "：页面出现未捕获异常：" + pageErrors.join(" | ")).toEqual([])
      expect(serverErrors, label + "：出现 5xx 响应：" + serverErrors.join(" | ")).toEqual([])
    })
  }
}
