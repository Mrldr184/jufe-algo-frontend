import { expect, test, type Page, type Route } from "@playwright/test"
import { THEME_STORAGE_KEY } from "../../src/shared/utils/theme"
import { FIXED_NOW_ISO, VISUAL_ROUTES, installApiMocks } from "./mocks"

/**
 * 首屏稳定性回归：首页统计骨架、排行榜置顶条/表格占位与数据态几何一致。
 * 挂起业务 API，等 300ms 揭示后量加载态，再放行响应量最终态；只比较可观察的几何与溢出，
 * 阈值两侧留有余量，避免像素取整/帧调度造成 flaky。
 */

const homeRoute = VISUAL_ROUTES.find((route) => route.name === "home")
const rankRoute = VISUAL_ROUTES.find((route) => route.name === "rank")
if (!homeRoute || !rankRoute) throw new Error("missing home/rank visual routes")

interface HeldApis {
  release: () => void
}

/** 业务 API 全部挂起，会话接口照常放行，让页面停留在首次加载态。 */
const holdApis = async (page: Page): Promise<HeldApis> => {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  // 只拦真实接口：Vite dev 还会把 src/**/api.ts 之类的模块作为 URL 提供。
  await page.route(
    (url) => url.pathname === "/api" || url.pathname.startsWith("/api/"),
    async (route: Route) => {
      const pathname = new URL(route.request().url()).pathname
      if (pathname !== "/api/auth/session") await gate
      await route.fallback().catch(() => {})
    },
  )
  return { release }
}

const prepare = async (page: Page): Promise<void> => {
  await page.clock.setFixedTime(new Date(FIXED_NOW_ISO))
  await page.addInitScript(
    (arg: { key: string; value: string }) => {
      window.localStorage.setItem(arg.key, arg.value)
    },
    { key: THEME_STORAGE_KEY, value: "light" },
  )
}

/** 等 LoadingState 超过 300ms 揭示阈值后可见，并让骨架的延迟揭示也落到 DOM。 */
const waitForReveal = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => {
      for (const state of Array.from(document.querySelectorAll('[data-testid="loading-state"]'))) {
        const style = getComputedStyle(state)
        const box = state.getBoundingClientRect()
        if (Number(style.opacity) > 0.5 && box.width > 0 && box.height > 0) return true
      }
      return false
    },
    undefined,
    { timeout: 10_000 },
  )
  await page.waitForFunction(
    () => {
      for (const selector of [".home-stats-skeleton", ".table-loading-skeleton"]) {
        const skeleton = document.querySelector(selector)
        if (skeleton && Number(getComputedStyle(skeleton).opacity) < 0.99) return false
      }
      return true
    },
    undefined,
    { timeout: 5_000 },
  )
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
}

const settle = async (page: Page): Promise<void> => {
  await page.waitForFunction(
    () => document.querySelectorAll('[data-testid="loading-state"]').length === 0,
    undefined,
    { timeout: 15_000 },
  )
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )
}

test("首页统计：加载骨架与数据态六卡几何一致，主列不被撑下去，且无横向溢出", async ({ page }) => {
  await prepare(page)
  await installApiMocks(page, homeRoute.session)
  const heldApis = await holdApis(page)
  try {
    await page.goto(homeRoute.path, { waitUntil: "domcontentloaded" })
    await waitForReveal(page)
    const held = await page.evaluate(() => {
      const rectOf = (element: Element | null) => {
        if (!element) return null
        const box = element.getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      }
      const skeleton = document.querySelector(".home-stats-skeleton")
      return {
        cards: Array.from(document.querySelectorAll(".home-stat"), (card) => rectOf(card)!),
        dashboard: rectOf(document.querySelector('[data-testid="home-dashboard"]')),
        mainTop: rectOf(document.querySelector(".home-main"))?.y ?? null,
        skeletonOpacity: skeleton ? Number(getComputedStyle(skeleton).opacity) : 0,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }
    })
    heldApis.release()
    await expect(page.getByTestId("home-dashboard-metrics")).toBeVisible()
    await expect(page.getByTestId("home-heatmap-grid")).toBeVisible()
    await settle(page)
    const final = await page.evaluate(() => {
      const rectOf = (element: Element | null) => {
        if (!element) return null
        const box = element.getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      }
      return {
        cards: Array.from(document.querySelectorAll(".home-stat"), (card) => rectOf(card)!),
        dashboard: rectOf(document.querySelector('[data-testid="home-dashboard"]')),
        mainTop: rectOf(document.querySelector(".home-main"))?.y ?? null,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }
    })
    expect(held.skeletonOpacity, "300ms 后首屏骨架应已揭示").toBeGreaterThan(0.9)
    expect(held.cards, "加载态应有六张同形占位卡").toHaveLength(6)
    expect(final.cards, "数据态应有六张统计卡").toHaveLength(6)
    expect(held.dashboard, "加载态应渲染首页统计区").not.toBeNull()
    expect(final.dashboard, "数据态应渲染首页统计区").not.toBeNull()
    for (let index = 0; index < 6; index += 1) {
      const before = held.cards[index]!
      const after = final.cards[index]!
      expect(
        Math.abs(before.x - after.x),
        "第 " + (index + 1) + " 张卡 x 位移",
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(before.y - after.y),
        "第 " + (index + 1) + " 张卡 y 位移",
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(before.width - after.width),
        "第 " + (index + 1) + " 张卡宽度差",
      ).toBeLessThanOrEqual(1)
      expect(
        Math.abs(before.height - after.height),
        "第 " + (index + 1) + " 张卡高度差",
      ).toBeLessThanOrEqual(1)
    }
    expect(held.mainTop, "应渲染首页主列").not.toBeNull()
    expect(final.mainTop, "数据态应渲染首页主列").not.toBeNull()
    expect(
      Math.abs((held.mainTop ?? 0) - (final.mainTop ?? 0)),
      "首页主列顶部不应因六卡展开而下移",
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs((held.dashboard?.height ?? 0) - (final.dashboard?.height ?? 0)),
      "统计区加载态与数据态总高应一致",
    ).toBeLessThanOrEqual(1)
    expect(held.overflow, "加载态页面不应横向溢出").toBe(false)
    expect(final.overflow, "数据态页面不应横向溢出").toBe(false)
    await expect(page.getByTestId("loading-state")).toHaveCount(0)
  } finally {
    heldApis.release()
  }
})

test("排行榜：置顶条与表格加载占位不推挤榜单，表头列宽稳定，且无横向溢出", async ({ page }) => {
  await prepare(page)
  await installApiMocks(page, rankRoute.session)
  const heldApis = await holdApis(page)
  try {
    await page.goto(rankRoute.path, { waitUntil: "domcontentloaded" })
    await waitForReveal(page)
    const held = await page.evaluate(() => {
      const rectOf = (element: Element | null) => {
        if (!element) return null
        const box = element.getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      }
      return {
        table: rectOf(document.querySelector('[data-testid="table-scroll"]')),
        card: rectOf(document.querySelector('[data-testid="layout-card"]')),
        headerX: Array.from(
          document.querySelectorAll('th[data-testid="data-header"]'),
          (header) => header.getBoundingClientRect().x,
        ),
        rows: document.querySelectorAll('[data-testid="data-row"]').length,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }
    })
    heldApis.release()
    await expect(page.getByTestId("data-row").first()).toBeVisible()
    await settle(page)
    const final = await page.evaluate(() => {
      const rectOf = (element: Element | null) => {
        if (!element) return null
        const box = element.getBoundingClientRect()
        return { x: box.x, y: box.y, width: box.width, height: box.height }
      }
      return {
        table: rectOf(document.querySelector('[data-testid="table-scroll"]')),
        card: rectOf(document.querySelector('[data-testid="layout-card"]')),
        headerX: Array.from(
          document.querySelectorAll('th[data-testid="data-header"]'),
          (header) => header.getBoundingClientRect().x,
        ),
        rows: document.querySelectorAll('[data-testid="data-row"]').length,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      }
    })
    expect(held.table, "加载态应渲染表格区域").not.toBeNull()
    expect(final.table, "数据态应渲染表格区域").not.toBeNull()
    expect(held.card, "加载态应渲染榜单卡片").not.toBeNull()
    expect(final.card, "数据态应渲染榜单卡片").not.toBeNull()
    expect(held.rows, "加载态不应出现真实数据行").toBe(0)
    expect(final.rows, "数据态应展示整页榜单").toBe(12)
    expect(
      Math.abs(held.table!.y - final.table!.y),
      "表格顶部不应因置顶条/排序说明到达而下移",
    ).toBeLessThanOrEqual(1)
    expect(
      Math.abs(held.table!.height - final.table!.height),
      "加载占位应与 12 行榜单高度相近",
    ).toBeLessThanOrEqual(8)
    expect(Math.abs(held.card!.y - final.card!.y), "榜单卡片顶部应稳定").toBeLessThanOrEqual(1)
    expect(final.headerX, "数据态应有 5 个表头列").toHaveLength(5)
    expect(held.headerX, "加载态表头列应已存在").toHaveLength(5)
    for (let index = 0; index < final.headerX.length; index += 1) {
      expect(
        Math.abs(held.headerX[index]! - final.headerX[index]!),
        "第 " + (index + 1) + " 列表头横向位置应稳定",
      ).toBeLessThanOrEqual(1)
    }
    expect(held.overflow, "加载态页面不应横向溢出").toBe(false)
    expect(final.overflow, "数据态页面不应横向溢出").toBe(false)
    await expect(page.getByTestId("loading-state")).toHaveCount(0)
    await expect(page.getByTestId("my-rank-bar")).toBeVisible()
  } finally {
    heldApis.release()
  }
})
