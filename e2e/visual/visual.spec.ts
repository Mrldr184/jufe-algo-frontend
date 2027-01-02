import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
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

const FILTER_CARD_IDS: Record<string, string> = {
  "admin-classes": "classes-filter-card",
  "admin-teachers": "teachers-filter-card",
  "admin-sync-jobs": "jobs-filter-card",
}

/** 轻量几何回归：只锁用户可见的对齐阈值，不锁截图与具体类名。 */
const assertUiAlignment = async (
  page: Page,
  routeName: string,
  projectName: string,
): Promise<void> => {
  const filterCardId = FILTER_CARD_IDS[routeName]
  if (filterCardId) {
    const card = page.getByTestId(filterCardId)
    await expect(card).toBeVisible()
    const metrics = await card.evaluate((element) => {
      const cardTop = element.getBoundingClientRect().top
      const firstLabel = element.querySelector("label")
      const controls = Array.from(element.querySelectorAll<HTMLElement>("select, input")).filter(
        (control) => control.getBoundingClientRect().width > 0,
      )
      const button = element.querySelector<HTMLElement>("button")
      const centerY = (rect: DOMRect) => rect.top + rect.height / 2
      return {
        cardTop,
        firstLabelTop: firstLabel ? firstLabel.getBoundingClientRect().top : null,
        controls: controls.map((control) => {
          const rect = control.getBoundingClientRect()
          return { height: rect.height, centerY: centerY(rect) }
        }),
        buttonCenterY: button ? centerY(button.getBoundingClientRect()) : null,
      }
    })
    expect(metrics.firstLabelTop, routeName + "：筛选卡应包含字段标签").not.toBeNull()
    expect(
      (metrics.firstLabelTop ?? 0) - metrics.cardTop,
      routeName + "：筛选卡首内容应距卡顶至少 12px",
    ).toBeGreaterThanOrEqual(12)
    expect(metrics.controls.length, routeName + "：筛选卡应包含控件").toBeGreaterThan(0)
    const heights = metrics.controls.map((item) => item.height)
    expect(
      Math.max(...heights) - Math.min(...heights),
      routeName + "：筛选控件高度应一致",
    ).toBeLessThanOrEqual(1)
    for (const height of heights) {
      expect(height, routeName + "：筛选控件高度应走 36px 基线").toBeGreaterThanOrEqual(35)
      expect(height, routeName + "：筛选控件高度应走 36px 基线").toBeLessThanOrEqual(37)
    }
    if (projectName === "desktop") {
      expect(metrics.buttonCenterY, routeName + "：筛选卡应有动作按钮").not.toBeNull()
      expect(
        Math.abs((metrics.buttonCenterY ?? 0) - metrics.controls[0]!.centerY),
        routeName + "：筛选按钮中心应与控件中心对齐",
      ).toBeLessThanOrEqual(2)
    }

    const alignment = await page.evaluate((cardTestId) => {
      const cardEl = document.querySelector<HTMLElement>('[data-testid="' + cardTestId + '"]')
      const label = cardEl?.querySelector<HTMLElement>("label")
      const header = document.querySelector<HTMLElement>('[data-testid="data-header"]')
      if (!label || !header) return null
      const paddingLeft = Number.parseFloat(getComputedStyle(header).paddingLeft) || 0
      return {
        labelLeft: label.getBoundingClientRect().left,
        headerTextLeft: header.getBoundingClientRect().left + paddingLeft,
      }
    }, filterCardId)
    expect(alignment, routeName + "：应能测量筛选标签与表头").not.toBeNull()
    expect(
      Math.abs((alignment?.headerTextLeft ?? 0) - (alignment?.labelLeft ?? 0)),
      routeName + "：表头文字左缘应与筛选标签左缘对齐",
    ).toBeLessThanOrEqual(2)
  }

  if (routeName === "admin-classes") {
    const createButton = page.getByRole("button", { name: "新建班级" })
    const mergeButton = page.getByRole("button", { name: "合并班级" })
    await expect(createButton).toBeVisible()
    await expect(mergeButton).toBeVisible()
    await expect(createButton).toBeEnabled()
    await expect(mergeButton).toBeEnabled()
    const boxes = [await createButton.boundingBox(), await mergeButton.boundingBox()]
    for (const box of boxes) {
      expect(box, "班级管理：页头按钮应可测量").not.toBeNull()
      expect(box!.height, "班级管理：页头按钮高度应为 32px 基线").toBeGreaterThanOrEqual(31)
      expect(box!.height, "班级管理：页头按钮高度应为 32px 基线").toBeLessThanOrEqual(33)
    }
    if (projectName === "desktop") {
      const headingBox = await page.getByTestId("crumb-current").boundingBox()
      expect(headingBox, "班级管理：页面标题应可测量").not.toBeNull()
      const headingCenter = headingBox!.y + headingBox!.height / 2
      for (const box of boxes) {
        const center = box!.y + box!.height / 2
        expect(
          Math.abs(center - headingCenter),
          "班级管理：页头按钮中心应与页面标题中心对齐",
        ).toBeLessThanOrEqual(2)
      }
    }
  }

  if (routeName === "dashboard-tasks" && projectName === "desktop") {
    const targets = [
      page.getByRole("group", { name: "任务状态筛选" }),
      page.getByTestId("admin-task-creator"),
      page.getByTestId("admin-task-filter"),
      page.getByTestId("admin-task-sync-at"),
    ]
    const centers: number[] = []
    for (const target of targets) {
      await expect(target).toBeVisible()
      const box = await target.boundingBox()
      expect(box, "后台任务管理：工具条元素应可测量").not.toBeNull()
      centers.push(box!.y + box!.height / 2)
    }
    expect(
      Math.max(...centers) - Math.min(...centers),
      "后台任务管理：状态 tabs / 输入框 / 筛选按钮 / 同步时间中心应对齐",
    ).toBeLessThanOrEqual(2)
  }

  if (routeName === "culture") {
    const tabs = page.getByRole("group", { name: "文化栏目筛选" })
    const note = page.getByText("荣誉长文（HONOR）只在荣誉墙展示，不进入普通列表")
    await expect(tabs).toBeVisible()
    await expect(note).toBeVisible()
    if (projectName === "desktop") {
      const tabsBox = await tabs.boundingBox()
      expect(tabsBox, "文化天地：栏目 tabs 应可测量").not.toBeNull()
      const noteTextCenter = await note.evaluate((element) => {
        const range = document.createRange()
        range.selectNodeContents(element)
        const rects = Array.from(range.getClientRects()).filter((rect) => rect.width > 0)
        const first = rects[0]
        return first ? first.top + first.height / 2 : null
      })
      expect(noteTextCenter, "文化天地：提示文字应可测量").not.toBeNull()
      const tabsCenter = tabsBox!.y + tabsBox!.height / 2
      expect(
        Math.abs((noteTextCenter ?? 0) - tabsCenter),
        "文化天地：提示文字中心应与栏目 tabs 中心对齐",
      ).toBeLessThanOrEqual(2)
    }
  }
}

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

      await test.step("对齐阈值", async () => {
        await assertUiAlignment(page, route.name, testInfo.project.name)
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
