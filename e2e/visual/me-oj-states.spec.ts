import AxeBuilder from "@axe-core/playwright"
import { expect, test, type Page } from "@playwright/test"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import path from "node:path"
import { OJ_OVERVIEW_SCENARIOS, type OjOverviewScenario } from "./ojOverviewFixtures"
import { VISUAL_ROUTES, VISUAL_THEMES, openVisualRoute, type VisualTheme } from "./mocks"

/**
 * /me/oj 统一同步行多状态矩阵：真实 Chromium × 三主题 × 1440/390。
 * 每个场景都断言六行骨架、可见动作与后端 actions 完全一致、无溢出/重叠、
 * 同步中断中性提示与真失败红字区分、共享授权详情无有效期且按状态给说明、页内引导弹窗，
 * 打开的授权弹层与引导弹窗均做 axe 可访问性扫描，以及按平台解绑的确认/请求路径；
 * 完整页面截图写入 test-results/acceptance-screens/me-oj/（visual workflow 的 acceptance-screenshots artifact）。
 */
const ROUTE = VISUAL_ROUTES.find((item) => item.name === "me-oj")
if (!ROUTE) throw new Error("missing visual route: me-oj")
const THEMES: VisualTheme[] = [...VISUAL_THEMES]
const SHOT_DIR = ["test-results", "acceptance-screens", "me-oj"]
const STRICT = process.env.AXE_STRICT === "1"
const EXCLUDED_RULES: string[] = STRICT ? [] : ["color-contrast"]

interface VisualTestInfo {
  config: { rootDir: string }
  project: { name: string }
  attach: (name: string, options: { path: string; contentType: string }) => Promise<void>
  annotations: Array<{ type: string; description?: string }>
}

const AUTH_TEXT: Record<string, string> = {
  ACTIVE: "已生效",
  PENDING: "待领取",
  EXPIRED: "已失效",
  REVOKED: "已撤销",
}

const PLATFORM_LABEL: Record<string, string> = {
  ATCODER: "AtCoder",
  LUOGU: "洛谷",
  QOJ: "QOJ",
}

const FAILURE_TEXT: Record<string, string> = {
  FETCH_HANDLE_NOT_FOUND: "平台账号不存在或已改名，请检查绑定的用户名。",
  restart_exceeded: "页面变化过于频繁，本轮同步已停止；请稍后重试，或在插件面板点「同步」重试。",
}

const REVOKED_HINT = "授权已撤销，同步已停止；重新连接即可恢复，已同步数据保留。"

const EXPAND_FOR_CAPTURE = [
  "html, body, #app { height: auto !important; min-height: 0 !important; overflow: visible !important; }",
  ".app-shell { height: auto !important; min-height: 100vh !important; overflow: visible !important; }",
  ".main { height: auto !important; overflow: visible !important; }",
].join("\n")

interface ButtonBox {
  action: string
  testId: string
  text: string
  left: number
  right: number
  top: number
  bottom: number
  width: number
  height: number
}

const overlaps = (a: ButtonBox, b: ButtonBox): boolean =>
  Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
  Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1

const collectLayout = async (page: Page) => {
  return page.evaluate(() => {
    const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="oj-row"]'))
    return {
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      tipText: document.querySelector('[data-testid="oj-plugin-tip"]')?.textContent ?? "",
      rows: rows.map((row) => {
        const rect = row.getBoundingClientRect()
        const buttons = Array.from(row.querySelectorAll<HTMLElement>("[data-action]")).map(
          (button) => {
            const box = button.getBoundingClientRect()
            return {
              action: button.dataset.action ?? "",
              testId: button.dataset.testid ?? "",
              text: (button.textContent ?? "").trim(),
              left: box.left,
              right: box.right,
              top: box.top,
              bottom: box.bottom,
              width: box.width,
              height: box.height,
            }
          },
        )
        return {
          platform: row.dataset.platform ?? "",
          channel: row.dataset.channel ?? "",
          bound: row.dataset.bound ?? "",
          left: rect.left,
          right: rect.right,
          top: rect.top,
          bottom: rect.bottom,
          actions: buttons,
        }
      }),
    }
  })
}

const assertLayout = (
  scenario: OjOverviewScenario,
  layout: Awaited<ReturnType<typeof collectLayout>>,
) => {
  const label = scenario.name
  expect(layout.scrollWidth, label + "：页面横向滚动").toBeLessThanOrEqual(layout.innerWidth + 1)
  expect(layout.bodyScrollWidth, label + "：body 横向滚动").toBeLessThanOrEqual(
    layout.innerWidth + 1,
  )
  expect(layout.tipText, label + "：列表上方插件同步说明").toContain("由浏览器插件同步")
  expect(layout.tipText, label + "：列表上方插件同步说明").toContain("不打开页面时不会同步")
  expect(
    layout.rows.map((row) => row.platform),
    label + "：六平台顺序/数量",
  ).toEqual(scenario.overview.items.map((item) => item.platform))
  layout.rows.forEach((row, index) => {
    const item = scenario.overview.items[index]!
    expect(row.channel, label + " / " + row.platform + "：渠道").toBe(item.channel)
    expect(row.bound, label + " / " + row.platform + "：绑定态").toBe(String(item.bound))
    expect(
      row.actions.map((button) => button.action),
      label + " / " + row.platform + "：动作",
    ).toEqual(item.actions)
    expect(row.left).toBeGreaterThanOrEqual(-1)
    expect(row.right).toBeLessThanOrEqual(layout.innerWidth + 1)
    if (index > 0) {
      expect(row.top, label + " / " + row.platform + "：行重叠").toBeGreaterThanOrEqual(
        layout.rows[index - 1]!.bottom - 1,
      )
    }
    for (const button of row.actions) {
      expect(button.width, label + "：动作宽度").toBeGreaterThan(0)
      expect(button.height, label + "：动作高度不足 36px").toBeGreaterThanOrEqual(35)
      expect(button.left).toBeGreaterThanOrEqual(row.left - 1)
      expect(button.right).toBeLessThanOrEqual(row.right + 1)
      expect(button.right).toBeLessThanOrEqual(layout.innerWidth + 1)
      if (button.action === "PLUGIN_GUIDE") {
        expect(button.text, label + " / " + row.platform + "：插件引导动作文案").toBe(
          item.bound ? "如何同步" : "如何绑定",
        )
      }
    }
    for (let i = 0; i < row.actions.length; i++) {
      for (let j = i + 1; j < row.actions.length; j++) {
        expect(
          overlaps(row.actions[i]!, row.actions[j]!),
          label + " / " + row.platform + "：动作按钮重叠",
        ).toBe(false)
      }
    }
  })
}

const assertSyncPresentation = async (page: Page, scenario: OjOverviewScenario) => {
  for (const item of scenario.overview.items) {
    const row = page.locator(`[data-testid="oj-row"][data-platform="${item.platform}"]`)
    const failure = row.locator('[data-testid="oj-failure"]')
    const hint = row.locator('[data-testid="oj-sync-hint"]')
    const label = scenario.name + " / " + item.platform
    if (item.sync.status === "FAILED" && !item.sync.interrupted) {
      const expected = FAILURE_TEXT[item.failure_code ?? ""]
      expect(expected, label + "：真失败文案映射缺失").toBeTruthy()
      await expect(failure, label + "：真失败应显示红色原因").toBeVisible()
      await expect(failure, label + "：真失败原因").toHaveText(expected!)
      await expect(hint, label + "：真失败不显示中性 hint").toHaveCount(0)
      const colors = await row.evaluate((element) => {
        const failureEl = element.querySelector<HTMLElement>('[data-testid="oj-failure"]')
        const summaryEl = element.querySelector<HTMLElement>('[data-testid="oj-sync-summary"]')
        return {
          failure: failureEl ? getComputedStyle(failureEl).color : "",
          summary: summaryEl ? getComputedStyle(summaryEl).color : "",
        }
      })
      expect(colors.failure, label + "：失败原因应为非中性色").not.toBe(colors.summary)
      continue
    }
    await expect(failure, label + "：非真失败不出现红字").toHaveCount(0)
    let expectedHint = ""
    if (item.channel === "PLUGIN" && !item.bound && item.binding_state === "AUTH_REVOKED") {
      expectedHint = REVOKED_HINT
    } else if (item.channel === "PLUGIN" && item.sync.interrupted) {
      const platformLabel = PLATFORM_LABEL[item.platform] ?? item.platform
      expectedHint = `上次同步未完成，不影响授权；下次打开${platformLabel}页面时，如已开启自动同步且到达设定间隔，插件会自动同步；也可在插件面板点「同步」立即继续。`
    }
    if (!expectedHint) {
      await expect(hint, label + "：无中断不显示 hint").toHaveCount(0)
      continue
    }
    await expect(hint, label + "：中断/撤销应显示中性提示").toBeVisible()
    await expect(hint, label + "：中性提示文案").toHaveText(expectedHint)
    const colors = await row.evaluate((element) => {
      const hintEl = element.querySelector<HTMLElement>('[data-testid="oj-sync-hint"]')
      const summaryEl = element.querySelector<HTMLElement>('[data-testid="oj-sync-summary"]')
      return {
        hint: hintEl ? getComputedStyle(hintEl).color : "",
        summary: summaryEl ? getComputedStyle(summaryEl).color : "",
      }
    })
    expect(colors.hint, label + "：中性提示应与次行同为 --ink-2").toBe(colors.summary)
  }
}

const runAxeScan = async (
  page: Page,
  reportName: string,
  label: string,
  testInfo: VisualTestInfo,
): Promise<void> => {
  await page.evaluate(async () => {
    await Promise.all(
      document.getAnimations().map((animation) => animation.finished.catch(() => undefined)),
    )
  })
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
  const reportDir = path.resolve(testInfo.config.rootDir, "..", "..", "test-results", "axe")
  await mkdir(reportDir, { recursive: true })
  const reportPath = path.join(reportDir, reportName + ".json")
  const report = {
    route: "me-oj",
    path: "/me/oj",
    context: reportName,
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
  await testInfo.attach(reportName + ".json", {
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
    label + "：存在 serious/critical 可访问性违规，详见 " + reportPath,
  ).toEqual([])
}

const assertAuthorizationDialogs = async (
  page: Page,
  scenario: OjOverviewScenario,
  theme: VisualTheme,
  testInfo: VisualTestInfo,
) => {
  for (const item of scenario.overview.items) {
    if (!item.actions.includes("MANAGE_AUTHORIZATION")) continue
    expect(
      item.authorization,
      scenario.name + "：" + item.platform + " 缺授权 fixture",
    ).toBeTruthy()
    const row = page.locator(`[data-testid="oj-row"][data-platform="${item.platform}"]`)
    await expect(row.locator('[data-testid="oj-bind"]')).toHaveCount(0)
    await expect(row.locator('[data-testid="oj-rebind"]')).toHaveCount(0)
    await row.locator('[data-testid="oj-manage-auth"]').click()
    const dialog = page.locator('[role="dialog"]')
    await expect(dialog).toBeVisible()
    await expect(dialog.locator('[data-testid="oj-auth-dialog"]')).toBeVisible()
    const effective = item.authorization!.effective_status
    await expect(dialog.locator('[data-testid="auth-detail-status"]')).toHaveText(
      AUTH_TEXT[effective]!,
    )
    await expect(dialog).not.toContainText("有效期")
    await expect(dialog.locator('[data-testid="auth-detail-scope"]')).toContainText("oj.sync")
    await expect(dialog.locator('[data-testid="auth-detail-scope"]')).toContainText("同步提交记录")
    await expect(dialog.locator('[data-testid="auth-detail-client"]')).toContainText("0.1.5")
    if (effective === "REVOKED") {
      await expect(dialog.locator('[data-testid="auth-detail-revoked-note"]')).toContainText(
        "已同步的数据仍保留",
      )
      await expect(dialog.locator('[data-testid="revoke-auth"]')).toHaveCount(0)
    } else if (effective === "EXPIRED") {
      await expect(dialog.locator('[data-testid="auth-detail-expired-note"]')).toHaveText(
        "授权已失效，请重新连接授权。",
      )
      await expect(dialog.locator('[data-testid="auth-detail-permanent"]')).toHaveCount(0)
      await expect(dialog).not.toContainText("授权一直有效，直到你撤销或解绑")
      await expect(dialog.locator('[data-testid="revoke-auth"]')).toHaveCount(0)
    } else if (effective === "PENDING") {
      await expect(dialog.locator('[data-testid="auth-detail-permanent"]')).toContainText(
        "领取码 2 分钟内有效；授权生效后一直有效，直到你撤销或解绑。",
      )
      await expect(dialog.locator('[data-testid="revoke-auth"]')).toBeVisible()
    } else {
      await expect(dialog.locator('[data-testid="auth-detail-permanent"]')).toContainText(
        "授权一直有效，直到你撤销或解绑",
      )
      await expect(dialog.locator('[data-testid="revoke-auth"]')).toBeVisible()
    }
    await expect(dialog.locator('[data-testid="oj-auth-guide"]')).toContainText("发起授权")
    await expect(dialog.locator('[data-testid="oj-auth-guide"]')).toContainText(
      "领取码 2 分钟内有效",
    )
    await expect(dialog.locator('[data-testid="oj-auth-guide"]')).toContainText("解绑")
    await expect(dialog.locator('[data-testid="oj-auth-install-link"]')).toHaveAttribute(
      "href",
      "/userscript",
    )
    await runAxeScan(
      page,
      "me-oj-auth-" +
        scenario.name +
        "-" +
        item.platform.toLowerCase() +
        "-" +
        theme +
        "-" +
        testInfo.project.name,
      scenario.name + " / 授权弹层 " + item.platform,
      testInfo,
    )
    await dialog.locator('button[aria-label="关闭"]').click()
    await expect(dialog).toHaveCount(0)
  }
}

const assertGuideDialog = async (
  page: Page,
  scenario: OjOverviewScenario,
  theme: VisualTheme,
  testInfo: VisualTestInfo,
) => {
  if (!scenario.guide) return
  const item = scenario.overview.items.find((entry) => entry.platform === scenario.guide)
  expect(item, scenario.name + "：缺少引导平台 fixture").toBeTruthy()
  const label = PLATFORM_LABEL[scenario.guide] ?? scenario.guide
  const expectedTitle = (item!.bound ? "如何同步" : "如何绑定") + label
  const row = page.locator(`[data-testid="oj-row"][data-platform="${scenario.guide}"]`)
  const guideButton = row.locator('[data-testid="oj-plugin-guide"]')
  await expect(guideButton).toBeVisible()
  await guideButton.click()
  const dialog = page.locator('[role="dialog"]')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute("aria-label", expectedTitle)
  const content = dialog.locator('[data-testid="plugin-guide-dialog"]')
  await expect(content).toBeVisible()
  await expect(content.locator('[data-testid="plugin-guide-steps"] > li')).toHaveCount(5)
  const text = await content.innerText()
  expect(text).toContain("打开并登录 " + label + " 官网")
  expect(text).toContain("JUFE 同步")
  expect(text).toContain("连接 JUFE Algo")
  expect(text).toContain("发起授权")
  expect(text).toContain("不打开 OJ 页面时不会同步")
  expect(text).toContain("如已开启自动同步且到达设定间隔")
  expect(text).toContain("在插件面板点「同步」")
  expect(text).toContain("30 分钟")
  expect(text).toContain("不影响授权")
  expect(text).toContain("只读取提交记录")
  expect(text).toContain("不上传代码")
  expect(text).toContain("不读取密码")
  expect(text).toContain("授权一直有效")
  expect(text).toContain("领取码 2 分钟内有效")
  expect(text).toContain("解绑")
  await expect(dialog.locator('[data-testid="plugin-guide-full-link"]')).toHaveAttribute(
    "href",
    "/userscript",
  )
  const metrics = await dialog.evaluate((element) => {
    const rect = element.getBoundingClientRect()
    const close = element.querySelector<HTMLElement>('[data-testid="plugin-guide-close"]')
    const closeRect = close?.getBoundingClientRect()
    return {
      left: rect.left,
      right: rect.right,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
      innerWidth: window.innerWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      closeHeight: closeRect?.height ?? 0,
      closeWidth: closeRect?.width ?? 0,
    }
  })
  expect(metrics.left).toBeGreaterThanOrEqual(-1)
  expect(metrics.right).toBeLessThanOrEqual(metrics.innerWidth + 1)
  expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth + 1)
  expect(metrics.docScrollWidth).toBeLessThanOrEqual(metrics.innerWidth + 1)
  expect(metrics.closeHeight).toBeGreaterThanOrEqual(31)
  expect(metrics.closeWidth).toBeGreaterThan(0)
  await runAxeScan(
    page,
    "me-oj-guide-" + scenario.name + "-" + theme + "-" + testInfo.project.name,
    scenario.name + " / 插件引导弹窗",
    testInfo,
  )
  await dialog.locator('[data-testid="plugin-guide-close"]').click()
  await expect(page.locator('[role="dialog"]')).toHaveCount(0)
  expect(new URL(page.url()).pathname).toBe("/me/oj")
}

const assertUnbindCommand = async (page: Page, scenario: OjOverviewScenario) => {
  if (!scenario.unbind) return
  const { platform, count } = scenario.unbind
  const row = page.locator(`[data-testid="oj-row"][data-platform="${platform}"]`)
  await row.locator('[data-testid="oj-unbind"]').click()
  const dialog = page.locator('[role="dialog"]')
  await expect(dialog).toBeVisible()
  await expect(dialog).toContainText("无法恢复")
  await expect(dialog).toContainText(String(count))
  const requestPromise = page.waitForRequest(
    (request) =>
      request.method() === "DELETE" &&
      new URL(request.url()).pathname.toLowerCase() ===
        `/api/oj/bindings/${platform}`.toLowerCase(),
  )
  await page.locator('[data-testid="confirm-ok"]').click()
  const request = await requestPromise
  expect(new URL(request.url()).pathname.toLowerCase()).toBe(
    `/api/oj/bindings/${platform}`.toLowerCase(),
  )
  await expect(page.locator('[data-testid="confirm-ok"]')).toHaveCount(0)
}

const captureScreenshot = async (
  page: Page,
  scenario: OjOverviewScenario,
  theme: VisualTheme,
  testInfo: VisualTestInfo,
) => {
  const content = page.locator("main.content .page").first()
  await expect(content).toBeVisible()
  await page.addStyleTag({ content: EXPAND_FOR_CAPTURE })
  await page.evaluate(async () => {
    await document.fonts.ready
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    )
  })
  const pageHeight = await page.evaluate(
    () =>
      (document.querySelector("main.content .page") as HTMLElement).getBoundingClientRect().height,
  )
  const dir = path.resolve(testInfo.config.rootDir, "..", "..", ...SHOT_DIR)
  await mkdir(dir, { recursive: true })
  const fileName = `${scenario.name}-${theme}-${testInfo.project.name}.png`
  const filePath = path.join(dir, fileName)
  await content.screenshot({ path: filePath, animations: "disabled", caret: "hide" })
  const buffer = await readFile(filePath)
  expect(buffer.subarray(0, 8).toString("hex"), "应为 PNG").toBe("89504e470d0a1a0a")
  expect(buffer.length).toBeGreaterThan(5000)
  const shotWidth = buffer.readUInt32BE(16)
  const shotHeight = buffer.readUInt32BE(20)
  expect(shotWidth).toBeGreaterThan(300)
  expect(shotHeight).toBeGreaterThan(400)
  expect(Math.abs(shotHeight - pageHeight)).toBeLessThanOrEqual(4)
  await testInfo.attach(fileName, { path: filePath, contentType: "image/png" })
}

for (const scenario of OJ_OVERVIEW_SCENARIOS) {
  for (const theme of THEMES) {
    test(`/me/oj 多状态 · ${scenario.name} · ${theme} · 几何/动作/截图一致`, async ({
      page,
    }, testInfo) => {
      const pageErrors: string[] = []
      page.on("pageerror", (error) => pageErrors.push(error.message))
      const serverErrors: string[] = []
      page.on("response", (response) => {
        if (response.url().includes("/api/") && response.status() >= 500) {
          serverErrors.push(response.status() + " " + response.url())
        }
      })

      await openVisualRoute(page, ROUTE, theme, { ojOverview: scenario.overview })
      await expect(page.locator('[data-testid="oj-row"]')).toHaveCount(6)
      await expect(
        page.getByText(
          "已绑定 " +
            scenario.overview.bound_count +
            " / " +
            scenario.overview.total_count +
            " 个平台",
        ),
      ).toBeVisible()

      assertLayout(scenario, await collectLayout(page))
      await assertSyncPresentation(page, scenario)
      await captureScreenshot(page, scenario, theme, testInfo)
      await assertAuthorizationDialogs(page, scenario, theme, testInfo)
      await assertGuideDialog(page, scenario, theme, testInfo)
      await assertUnbindCommand(page, scenario)

      expect(pageErrors, scenario.name + "：未捕获异常 " + pageErrors.join(" | ")).toEqual([])
      expect(serverErrors, scenario.name + "：5xx " + serverErrors.join(" | ")).toEqual([])
    })
  }
}
