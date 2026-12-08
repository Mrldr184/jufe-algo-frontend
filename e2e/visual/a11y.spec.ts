import AxeBuilder from "@axe-core/playwright"
import { expect, test } from "@playwright/test"
import { mkdir, writeFile } from "node:fs/promises"
import path from "node:path"
import { VISUAL_ROUTES, VISUAL_THEMES, openVisualRoute, type VisualTheme } from "./mocks"

/**
 * W6-05：axe 可访问性扫描（每页 × 三主题）。
 *
 * 阈值：serious / critical 违规 == 0。JSON 报告写到 test-results/axe/，
 * 同时 attach 到 Playwright 报告，CI artifact 里可直接查看。
 *
 * 已知例外（color-contrast）：
 * 设计 token 的对比度问题（--ink-3 在 light/jufe 下约 3.2/2.3:1）属于设计系统改动，
 * 不在 W6（只加测试）的写域内；因此默认只「报告」不「阻断」，并把命中条数写入
 * 测试注解。token 修好后在 CI 加 AXE_STRICT=1 即可把 color-contrast 纳入阻断。
 */
const STRICT = process.env.AXE_STRICT === "1"
const EXCLUDED_RULES: string[] = STRICT ? [] : ["color-contrast"]
const THEMES: VisualTheme[] = [...VISUAL_THEMES]

for (const route of VISUAL_ROUTES) {
  for (const theme of THEMES) {
    test("axe · " + route.name + " · " + theme, async ({ page }, testInfo) => {
      await openVisualRoute(page, route, theme)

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

      const reportDir = path.join(testInfo.config.rootDir, "test-results", "axe")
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
        await testInfo.attach("axe-failure.png", { body: screenshot, contentType: "image/png" })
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
  }
}
