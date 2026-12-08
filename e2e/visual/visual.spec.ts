import { expect, test } from "@playwright/test"
import { VISUAL_ROUTES, VISUAL_THEMES, openVisualRoute, type VisualTheme } from "./mocks"

/**
 * W6-02/W6-03：三主题 × 1440/390 的页面截图与溢出回归。
 *
 * 每个路由 × 每个主题 × 每个 project（desktop/mobile）各一条用例：
 * 1) 断言页面级没有横向滚动（documentElement.scrollWidth <= innerWidth + 1）；
 * 2) 断言 main.content 里的 .card 不越出视口（表格/热力图必须在卡内滚动或省略）；
 * 3) attach 全页截图到报告，并交给 toHaveScreenshot 做基线比对。
 *
 * 基线：首次运行（updateSnapshots: missing）会生成到
 * e2e/visual/visual.spec.ts-snapshots/，提交进仓后才有比对意义。
 */
const THEMES: VisualTheme[] = [...VISUAL_THEMES]

for (const route of VISUAL_ROUTES) {
  for (const theme of THEMES) {
    test(route.name + " · " + theme + " · 溢出断言与截图", async ({ page }, testInfo) => {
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

      // --- 2) 卡片不越出视口（超宽内容只能在卡内滚动） ---
      const overflowingCards = await page.evaluate(() =>
        Array.from(document.querySelectorAll("main.content .card"))
          .map((element) => {
            const rect = element.getBoundingClientRect()
            return {
              className: element.getAttribute("class") ?? "",
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
            }
          })
          .filter(
            (rect) => rect.width > 0 && (rect.right > window.innerWidth + 1 || rect.left < -1),
          ),
      )
      expect(
        overflowingCards,
        label +
          "：以下卡片越出视口（应改为卡内滚动或长文本省略）：" +
          JSON.stringify(overflowingCards),
      ).toEqual([])

      // --- 3) 截图：attach 供人工复核 + toHaveScreenshot 做基线 ---
      const name = route.name + "-" + theme
      const screenshot = await page.screenshot({
        fullPage: true,
        animations: "disabled",
        caret: "hide",
      })
      await testInfo.attach(name + ".png", { body: screenshot, contentType: "image/png" })
      await expect(page).toHaveScreenshot(name + ".png", {
        fullPage: true,
        maxDiffPixelRatio: 0.01,
        animations: "disabled",
        caret: "hide",
      })

      expect(pageErrors, label + "：页面出现未捕获异常：" + pageErrors.join(" | ")).toEqual([])
      expect(serverErrors, label + "：出现 5xx 响应：" + serverErrors.join(" | ")).toEqual([])
    })
  }
}
