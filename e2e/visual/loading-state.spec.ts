import { expect, test, type Page } from "@playwright/test"
import { installApiMocks } from "./mocks"

/**
 * 加载呈现回归：LoadingState 300ms 内不揭示；AppTable 有旧行时刷新保留旧行。
 *
 * 用真实 /tasks 页面 + 延迟的 /api/tasks 响应；采样 LoadingState 的计算透明度与表格区域的
 * aria-busy，不断言 DOM 结构 / class。阈值两侧留宽区间（250ms 前必须隐藏、380ms 后必须可见），
 * 避免帧调度抖动造成 flaky。
 */

interface LoadingInsert {
  t: number
  inTable: boolean
  opacity: number
}

interface LoadingSample {
  t: number
  inTable: boolean
  opacity: number
  visible: boolean
}

interface LoadingTimeline {
  inserts: LoadingInsert[]
  samples: LoadingSample[]
}

interface RefreshWatch {
  tableLoadingSeen: boolean
  rowDropped: boolean
  minRows: number
}

declare global {
  interface Window {
    __loadingTimeline?: LoadingTimeline
    __refreshWatch?: RefreshWatch
  }
}

const TABLE_REGION = "数据表格，可横向滚动"

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

/** 在页面脚本运行前装上采样器：逐帧读取 LoadingState 计算样式，并记录每个实例的挂载时刻 */
const observeLoadingStates = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const timeline: LoadingTimeline = { inserts: [], samples: [] }
    window.__loadingTimeline = timeline

    const readState = (element: Element): { opacity: number; visible: boolean } => {
      const style = getComputedStyle(element)
      const opacity = Number(style.opacity)
      const box = element.getBoundingClientRect()
      const visible =
        style.display !== "none" &&
        style.visibility !== "hidden" &&
        opacity > 0.01 &&
        box.width > 0 &&
        box.height > 0
      return { opacity, visible }
    }

    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of Array.from(mutation.addedNodes)) {
          if (!(node instanceof Element)) continue
          const states = [
            ...(node.matches('[data-testid="loading-state"]') ? [node] : []),
            ...Array.from(node.querySelectorAll('[data-testid="loading-state"]')),
          ]
          for (const state of states) {
            timeline.inserts.push({
              t: performance.now(),
              inTable: state.closest("table") !== null,
              opacity: readState(state).opacity,
            })
          }
        }
      }
    }).observe(document, { childList: true, subtree: true })

    const sample = (): void => {
      for (const state of Array.from(document.querySelectorAll('[data-testid="loading-state"]'))) {
        const { opacity, visible } = readState(state)
        timeline.samples.push({
          t: performance.now(),
          inTable: state.closest("table") !== null,
          opacity,
          visible,
        })
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
}

const readTimeline = async (page: Page): Promise<LoadingTimeline> => {
  const timeline = await page.evaluate(() => window.__loadingTimeline)
  expect(timeline, "应采到 LoadingState 时间线").toBeTruthy()
  if (!timeline) throw new Error("应采到 LoadingState 时间线")
  return timeline
}

const waitForTasks = async (page: Page): Promise<void> => {
  await expect(page.getByTestId("data-row").first()).toBeVisible()
  await expect(page.getByTestId("data-row").first()).toContainText("冬季集训")
}

test("响应 <300ms：LoadingState 从未可见，正式内容出现", async ({ page }) => {
  await observeLoadingStates(page)
  await installApiMocks(page, "student")
  await page.route(
    (url) => url.pathname === "/api/tasks",
    async (route) => {
      await delay(100)
      await route.fallback()
    },
  )

  await page.goto("/tasks")
  await waitForTasks(page)
  await expect(page.getByTestId("loading-state")).toHaveCount(0)

  const timeline = await readTimeline(page)
  expect(
    timeline.inserts.some((item) => item.inTable),
    "表格 LoadingState 应至少挂载过一次（否则断言是空转）",
  ).toBe(true)
  expect(
    timeline.samples.filter((item) => item.visible),
    "100ms 响应下不应有任何 LoadingState 可见",
  ).toEqual([])
  expect(
    timeline.inserts.filter((item) => item.opacity > 0.01),
    "LoadingState 挂载时就必须不可见",
  ).toEqual([])
})

test("响应 >300ms：前 300ms 不可见，之后可见，内容到达后加载态结束", async ({ page }) => {
  await observeLoadingStates(page)
  await installApiMocks(page, "student")
  await page.route(
    (url) => url.pathname === "/api/tasks",
    async (route) => {
      await delay(800)
      await route.fallback()
    },
  )

  await page.goto("/tasks")
  const region = page.getByRole("region", { name: TABLE_REGION })
  await expect(region).toHaveAttribute("aria-busy", "true")
  await expect(region.getByTestId("loading-state")).toHaveCount(1)
  await waitForTasks(page)
  await expect(page.getByTestId("loading-state")).toHaveCount(0)

  const timeline = await readTimeline(page)
  const insert = timeline.inserts.find((item) => item.inTable)
  expect(insert, "表格 LoadingState 应挂载过").toBeTruthy()
  if (!insert) throw new Error("表格 LoadingState 应挂载过")

  const samples = timeline.samples
    .filter((item) => item.inTable)
    .map((item) => ({ ...item, elapsed: item.t - insert.t }))

  const before = samples.filter((item) => item.elapsed >= -20 && item.elapsed < 250)
  expect(before.length, "应采到 300ms 之前的样本").toBeGreaterThan(0)
  for (const item of before) {
    expect(item.visible, "300ms 前不应可见（" + item.elapsed.toFixed(0) + "ms）").toBe(false)
  }

  const after = samples.filter((item) => item.elapsed >= 380 && item.elapsed <= 700)
  expect(after.length, "应采到 300ms 之后的样本").toBeGreaterThan(0)
  for (const item of after) {
    expect(item.visible, "300ms 后应可见（" + item.elapsed.toFixed(0) + "ms）").toBe(true)
  }

  const firstVisible = samples.find((item) => item.visible)
  expect(firstVisible, "加载态最终应揭示").toBeTruthy()
  expect(firstVisible?.elapsed ?? -1, "揭示不应早于 300ms（留 50ms 容差）").toBeGreaterThanOrEqual(
    250,
  )
  expect(firstVisible?.elapsed ?? 1e9, "揭示应在 300ms 后很快发生").toBeLessThanOrEqual(450)
})

test("已有数据刷新：保留旧行、不出现整表 LoadingState，并用 aria-busy 标记刷新", async ({
  page,
}) => {
  let tasksDelayMs = 0
  await installApiMocks(page, "student")
  await page.route(
    (url) => url.pathname === "/api/tasks",
    async (route) => {
      if (tasksDelayMs > 0) await delay(tasksDelayMs)
      await route.fallback()
    },
  )

  await page.goto("/tasks")
  await waitForTasks(page)
  const rows = page.getByTestId("data-row")
  const rowCount = await rows.count()
  expect(rowCount).toBeGreaterThan(0)
  const firstRowText = await rows.first().textContent()

  const region = page.getByRole("region", { name: TABLE_REGION })
  await expect(region).not.toHaveAttribute("aria-busy", "true")

  await page.evaluate(() => {
    const watch: RefreshWatch = {
      tableLoadingSeen: false,
      rowDropped: false,
      minRows: Number.POSITIVE_INFINITY,
    }
    window.__refreshWatch = watch
    const inspect = (): void => {
      const loaders = Array.from(document.querySelectorAll('[data-testid="loading-state"]'))
      if (loaders.some((loader) => loader.closest("table") !== null)) {
        watch.tableLoadingSeen = true
      }
      const count = document.querySelectorAll('[data-testid="data-row"]').length
      if (count === 0) watch.rowDropped = true
      watch.minRows = Math.min(watch.minRows, count)
    }
    new MutationObserver(inspect).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
    })
    inspect()
  })

  tasksDelayMs = 1200
  await page.getByTestId("task-refresh").click()

  await expect(region).toHaveAttribute("aria-busy", "true")
  await expect(rows).toHaveCount(rowCount)
  await expect(rows.first()).toBeVisible()
  await expect(region.getByTestId("loading-state")).toHaveCount(0)

  await expect(region).not.toHaveAttribute("aria-busy", "true", { timeout: 10_000 })
  await expect(rows).toHaveCount(rowCount)
  await expect(rows.first()).toBeVisible()
  expect(await rows.first().textContent()).toBe(firstRowText)

  const watch = await page.evaluate(() => window.__refreshWatch)
  expect(watch, "刷新监视器应已安装").toBeTruthy()
  expect(watch?.tableLoadingSeen, "刷新期间不应插入整表 LoadingState").toBe(false)
  expect(watch?.rowDropped, "刷新期间旧行不应消失").toBe(false)
  expect(watch?.minRows, "刷新期间行数不应减少").toBe(rowCount)
})
