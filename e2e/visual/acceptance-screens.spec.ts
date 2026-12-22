import { expect, test, type Page } from "@playwright/test"
import { mkdir, readFile } from "node:fs/promises"
import path from "node:path"
import { VISUAL_ROUTES, openVisualRoute, type VisualRoute } from "./mocks"

/**
 * 验收截图：首页与训练页在 1440 / 390 宽、深色主题下各截一张完整页面内容图。
 * 写入仓库根 test-results/acceptance-screens/（workflow 以 acceptance-screenshots artifact 上传，
 * 同时作为 test attachment 进入 playwright-visual-results），成功路径也会产出。
 * 注意 Playwright 的 FullConfig.rootDir = configDir + testDir（这里是 e2e/visual），
 * 不是仓库根；相对它向上两级才与 workflow 上传的 test-results/acceptance-screens/ 对齐。
 * 截图对象是 main.content 里的 .page：应用壳的滚动发生在 .main 内，直接做元素截图只会
 * 绘制当前视口、视口外是黑色空白；因此截图前仅在当前页面临时把 shell / .main 展开为
 * 自然高度、overflow visible（不改产品 CSS、宽度或主题），等两帧后再截完整 .page。
 */
const routeOf = (name: string): VisualRoute => {
  const route = VISUAL_ROUTES.find((item) => item.name === name)
  if (!route) throw new Error("missing visual route: " + name)
  return route
}

const SCREENSHOT_DIR = ["test-results", "acceptance-screens"]

/** 仅用于截图：临时展开真实滚动容器，让视口外内容也参与布局与绘制（页面关闭即失效）。 */
const EXPAND_FOR_CAPTURE = [
  "html, body, #app { height: auto !important; min-height: 0 !important; overflow: visible !important; }",
  ".app-shell { height: auto !important; min-height: 100vh !important; overflow: visible !important; }",
  ".main { height: auto !important; overflow: visible !important; }",
].join("\n")

/** 完整页面内容至少应超过的高度：首页 1440 超过一屏，首页/训练页 390 远超一屏。 */
const FULL_HEIGHT_FLOOR: Record<string, number> = {
  "home-1440": 901,
  "home-390": 1500,
  "training-390": 1000,
}

interface ScreenshotCase {
  name: string
  width: number
  height: number
  route: VisualRoute
  waitFor: (page: Page) => Promise<void>
}

const waitHome = async (page: Page): Promise<void> => {
  await expect(page.getByTestId("home-heatmap-grid")).toBeVisible()
}

const waitTraining = async (page: Page): Promise<void> => {
  await expect(page.locator('[data-testid="stats-heatmap"] .heat')).toBeVisible()
}

const CASES: ScreenshotCase[] = [
  { name: "home-1440", width: 1440, height: 900, route: routeOf("home"), waitFor: waitHome },
  { name: "home-390", width: 390, height: 844, route: routeOf("home"), waitFor: waitHome },
  {
    name: "training-1440",
    width: 1440,
    height: 900,
    route: routeOf("training"),
    waitFor: waitTraining,
  },
  {
    name: "training-390",
    width: 390,
    height: 844,
    route: routeOf("training"),
    waitFor: waitTraining,
  },
]

for (const item of CASES) {
  test(`验收截图 · ${item.name} · dark`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: item.width, height: item.height })
    await openVisualRoute(page, item.route, "dark")
    await item.waitFor(page)
    const content = page.locator("main.content .page").first()
    await expect(content).toBeVisible()
    await page.addStyleTag({ content: EXPAND_FOR_CAPTURE })
    await page.evaluate(async () => {
      await document.fonts.ready
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
    })
    const layout = await page.evaluate(() => {
      const main = document.querySelector(".main") as HTMLElement
      const pageEl = document.querySelector("main.content .page") as HTMLElement
      const pageRect = pageEl.getBoundingClientRect()
      const last = pageEl.lastElementChild?.getBoundingClientRect()
      return {
        mainOverflowY: getComputedStyle(main).overflowY,
        mainClientHeight: main.clientHeight,
        mainScrollHeight: main.scrollHeight,
        pageWidth: pageRect.width,
        pageHeight: pageRect.height,
        lastSectionBottom: last?.bottom ?? 0,
        pageBottom: pageRect.bottom,
        viewportHeight: window.innerHeight,
      }
    })
    expect(layout.mainOverflowY, "截图前应展开 .main 滚动容器").toBe("visible")
    expect(layout.mainScrollHeight, "展开后 .main 不应再有内部滚动截断").toBeLessThanOrEqual(
      layout.mainClientHeight + 1,
    )
    expect(layout.lastSectionBottom).toBeLessThanOrEqual(layout.pageBottom + 1)
    expect(layout.pageHeight).toBeGreaterThan(400)
    const floor = FULL_HEIGHT_FLOOR[item.name]
    if (floor) expect(layout.pageHeight).toBeGreaterThan(floor)

    const dir = path.resolve(testInfo.config.rootDir, "..", "..", ...SCREENSHOT_DIR)
    await mkdir(dir, { recursive: true })
    const fileName = `${item.name}-dark-${testInfo.project.name}.png`
    const filePath = path.join(dir, fileName)
    await content.screenshot({ path: filePath, animations: "disabled", caret: "hide" })
    const buffer = await readFile(filePath)
    expect(buffer.subarray(0, 8).toString("hex"), "应为 PNG").toBe("89504e470d0a1a0a")
    expect(buffer.length).toBeGreaterThan(5000)
    const shotWidth = buffer.readUInt32BE(16)
    const shotHeight = buffer.readUInt32BE(20)
    expect(Math.abs(shotWidth - layout.pageWidth)).toBeLessThanOrEqual(2)
    expect(
      Math.abs(shotHeight - layout.pageHeight),
      "截图高度应与展开后的页面内容高度一致",
    ).toBeLessThanOrEqual(2)
    if (floor) expect(shotHeight).toBeGreaterThan(floor)
    await testInfo.attach(fileName, { path: filePath, contentType: "image/png" })
  })
}
