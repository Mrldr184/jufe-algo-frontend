import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { VISUAL_ROUTES, VISUAL_THEMES, openVisualRoute, type VisualTheme } from "./mocks"

/**
 * W6-02/03/05：三主题 × 1440/390 的页面级溢出/异常与 axe 可访问性回归。
 *
 * 每个 路由 × 主题 × 视口 只打开一次页面：先做行为断言（页面级横向滚动、宽内容容器越界、
 * pageerror、5xx），再做 axe 扫描（serious / critical 违规 == 0）。只锁行为，不做像素截图
 * 比对，也不生成任何基线。
 *
 * axe 报告写到 test-results/axe/，同时 attach 到 Playwright 报告，CI artifact 里可直接查看。
 * color-contrast 口径：
 * - CI 的 visual-regression.yml 固定 AXE_STRICT=1：serious/critical（含 color-contrast）全部阻断；
 * - 本地默认不阻断（AXE_STRICT!==1 时排除 color-contrast），便于排障；
 * - token 值另有 src/shared/ui/__tests__/theme-contrast.test.ts 的单测护栏（AA ≥4.5:1）。
 */
const THEMES: VisualTheme[] = [...VISUAL_THEMES]
const STRICT = process.env.AXE_STRICT === "1"
const EXCLUDED_RULES: string[] = STRICT ? [] : ["color-contrast"]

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
    test(route.name + " · " + theme + " · 溢出与可访问性", async ({ page }, testInfo) => {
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
      const label = route.name + " / " + theme + " / " + testInfo.project.name

      await test.step("溢出与异常断言", async () => {
        // --- 1) 页面级横向溢出（W6-03 的硬断言） ---
        const metrics = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          bodyScrollWidth: document.body.scrollWidth,
          innerWidth: window.innerWidth,
        }))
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

      await test.step("axe 可访问性扫描", async () => {
        const results = await new AxeBuilder({ page }).analyze()
        const serialize = (items: typeof results.violations) =>
          items.map((violation) => ({
            id: violation.id,
            impact: violation.impact,
            help: violation.help,
            helpUrl: violation.helpUrl,
            tags: violation.tags,
            nodes: violation.nodes.map((node) => ({
              target: node.target,
              html: node.html,
              failureSummary: node.failureSummary,
            })),
          }))

        const blocking = results.violations.filter(
          (violation) =>
            (violation.impact === "serious" || violation.impact === "critical") &&
            !EXCLUDED_RULES.includes(violation.id),
        )
        const knownExcluded = results.violations.filter(
          (violation) =>
            (violation.impact === "serious" || violation.impact === "critical") &&
            EXCLUDED_RULES.includes(violation.id),
        )

        // rootDir 是配置目录（e2e/visual），不是仓库根；向上两级才与 workflow 上传的
        // 根 test-results/ 对齐（与 acceptance-screens.spec.ts 同口径）。
        const reportDir = path.resolve(testInfo.config.rootDir, "..", "..", "test-results", "axe")
        await mkdir(reportDir, { recursive: true })
        const fileName = route.name + "-" + theme + "-" + testInfo.project.name + ".json"
        const reportPath = path.join(reportDir, fileName)
        const report = {
          route: route.name,
          path: route.path,
          theme,
          project: testInfo.project.name,
          url: page.url(),
          generated_at: new Date().toISOString(),
          axe_version: results.testEngine.version,
          blocking_rules: EXCLUDED_RULES,
          counts: {
            violations: results.violations.length,
            blocking: blocking.length,
            incomplete: results.incomplete.length,
            passes: results.passes.length,
          },
          blocking: serialize(blocking),
          known_excluded: serialize(knownExcluded),
          violations: serialize(results.violations),
        }
        await writeFile(reportPath, JSON.stringify(report, null, 2) + "\n", "utf8")
        await testInfo.attach("axe-" + route.name + "-" + theme + ".json", {
          path: reportPath,
          contentType: "application/json",
        })

        if (knownExcluded.length) {
          testInfo.annotations.push({
            type: "a11y-known-excluded",
            description:
              "已知但暂不阻断：" +
              knownExcluded
                .map((violation) => violation.id + "(" + violation.nodes.length + " 节点)")
                .join("，"),
          })
        }

        if (blocking.length) {
          const screenshot = await page.screenshot({
            fullPage: true,
            animations: "disabled",
            caret: "hide",
          })
          await testInfo.attach("axe-failure.png", {
            body: screenshot,
            contentType: "image/png",
          })
        }

        expect(
          blocking.map(
            (violation) =>
              violation.id +
              "[" +
              String(violation.impact) +
              "] " +
              violation.help +
              "（" +
              String(violation.nodes.length) +
              " 节点）",
          ),
          route.name + " / " + theme + "：存在 serious/critical 可访问性违规，详见 " + reportPath,
        ).toEqual([])
      })

      // axe 扫描期间页面仍在运行：再查一次未捕获异常与 5xx，确保扫描触发的异步错误也失败。
      await test.step("扫描后异常与 5xx 复查", async () => {
        expect(pageErrors, label + "：页面出现未捕获异常：" + pageErrors.join(" | ")).toEqual([])
        expect(serverErrors, label + "：出现 5xx 响应：" + serverErrors.join(" | ")).toEqual([])
      })
    })
  }
}
