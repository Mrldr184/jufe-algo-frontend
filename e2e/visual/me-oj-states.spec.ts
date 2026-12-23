import { expect, test, type Page } from "@playwright/test"
import { mkdir, readFile } from "node:fs/promises"
import path from "node:path"
import { OJ_OVERVIEW_SCENARIOS, type OjOverviewScenario } from "./ojOverviewFixtures"
import { VISUAL_ROUTES, VISUAL_THEMES, openVisualRoute, type VisualTheme } from "./mocks"

/**
 * /me/oj 统一同步行多状态矩阵：真实 Chromium × 三主题 × 1440/390。
 * 每个场景都断言六行骨架、可见动作与后端 actions 完全一致、无溢出/重叠、
 * 共享授权详情按 effective_status 显示，以及按平台解绑的确认/请求路径；
 * 完整页面截图写入 test-results/acceptance-screens/me-oj/（visual workflow 的 acceptance-screenshots artifact）。
 */
const ROUTE = VISUAL_ROUTES.find((item) => item.name === "me-oj")
if (!ROUTE) throw new Error("missing visual route: me-oj")
const THEMES: VisualTheme[] = [...VISUAL_THEMES]
const SHOT_DIR = ["test-results", "acceptance-screens", "me-oj"]

const AUTH_TEXT: Record<string, string> = {
  ACTIVE: "已生效",
  PENDING: "待领取",
  EXPIRED: "已过期",
  REVOKED: "已撤销",
}

const EXPAND_FOR_CAPTURE = [
  "html, body, #app { height: auto !important; min-height: 0 !important; overflow: visible !important; }",
  ".app-shell { height: auto !important; min-height: 100vh !important; overflow: visible !important; }",
  ".main { height: auto !important; overflow: visible !important; }",
].join("\n")

interface ButtonBox {
  action: string
  testId: string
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
      rows: rows.map((row) => {
        const rect = row.getBoundingClientRect()
        const buttons = Array.from(row.querySelectorAll<HTMLElement>("[data-action]")).map(
          (button) => {
            const box = button.getBoundingClientRect()
            return {
              action: button.dataset.action ?? "",
              testId: button.dataset.testid ?? "",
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

const assertAuthorizationDialogs = async (page: Page, scenario: OjOverviewScenario) => {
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
    await expect(dialog.locator('[data-testid="auth-detail-status"]')).toHaveText(
      AUTH_TEXT[item.authorization!.effective_status]!,
    )
    await dialog.locator('button[aria-label="关闭"]').click()
    await expect(dialog).toHaveCount(0)
  }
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
  testInfo: {
    config: { rootDir: string }
    project: { name: string }
    attach: (name: string, options: { path: string; contentType: string }) => Promise<void>
  },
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
      await captureScreenshot(page, scenario, theme, testInfo)
      await assertAuthorizationDialogs(page, scenario)
      await assertUnbindCommand(page, scenario)

      expect(pageErrors, scenario.name + "：未捕获异常 " + pageErrors.join(" | ")).toEqual([])
      expect(serverErrors, scenario.name + "：5xx " + serverErrors.join(" | ")).toEqual([])
    })
  }
}
