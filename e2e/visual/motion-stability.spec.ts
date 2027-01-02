import { expect, test, type Page, type Route } from "@playwright/test"
import { installApiMocks } from "./mocks"

/**
 * 动效稳定性回归（空态回访、减少动态、隐藏 LoadingState）：
 * - 首页四张列表卡上次结果为空时，KeepAlive 回访刷新在途保持空态，不闪 LoadingState；
 * - 减少动态偏好下 spinner / skeleton 停用，抽屉一步到位，侧栏与按钮过渡近零，颜色反馈保留；
 * - LoadingState 在 300ms 揭示阈值前不运行 spinner / skeleton 动画，揭示后才 running。
 * 断言可观察的可见性、请求、计算样式与 Web Animations 状态；阈值两侧留宽区间避免帧调度抖动。
 */

interface LoadingFrame {
  t: number
  opacity: number
  visible: boolean
  spinPlayState: string | null
  skeletonPlayState: string | null
  spinName: string | null
  skeletonName: string | null
  running: string[]
  paused: string[]
  spinTime: number | null
  skeletonTime: number | null
}

declare global {
  interface Window {
    __motionFrames?: LoadingFrame[]
    __motionMountedAt?: number | null
    __loadingAdds?: number
  }
}

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

const pathnameOf = (page: Page): string => new URL(page.url()).pathname

const nextPaint = (page: Page): Promise<void> =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      }),
  )

const jsonResponse = (status: number, body: unknown) => ({
  status,
  contentType: "application/json; charset=utf-8",
  body: JSON.stringify(body),
})

const maxDurationSeconds = (value: string): number => {
  const toSeconds = (part: string): number => {
    const number = Number.parseFloat(part)
    if (!Number.isFinite(number)) return 0
    return part.trim().endsWith("ms") ? number / 1000 : number
  }
  const parts = value.split(",").map((part) => part.trim())
  return Math.max(0, ...parts.map(toSeconds))
}

/** 窄屏（390 项目）侧栏是抽屉：先点汉堡再点菜单；桌面直接点 */
const openSidebarIfNarrow = async (page: Page): Promise<void> => {
  const width = page.viewportSize()?.width ?? 1280
  if (width > 860) return
  await page.getByTestId("sidebar-hamburger").click()
}

const clickNav = async (page: Page, href: string): Promise<void> => {
  await openSidebarIfNarrow(page)
  await page.locator('[data-testid="sidebar-nav"] a[href="' + href + '"]').click()
  await expect.poll(() => pathnameOf(page)).toBe(href)
}

/** 逐帧记录表格内 LoadingState 的透明度、spinner / skeleton 计算样式与运行中的动画 */
const observeLoadingAnimation = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    const frames: LoadingFrame[] = []
    window.__motionFrames = frames
    // 揭示阈值从组件挂载开始计时；rAF 首帧可能因调度晚到，用插入时刻而不是首帧作为基准。
    window.__motionMountedAt = null
    const recordMount = (node: Node): void => {
      if (window.__motionMountedAt !== null || !(node instanceof Element)) return
      const states = [
        ...(node.matches('[data-testid="loading-state"]') ? [node] : []),
        ...Array.from(node.querySelectorAll('[data-testid="loading-state"]')),
      ]
      if (states.some((state) => state.closest("table") !== null)) {
        window.__motionMountedAt = Math.round(performance.now() * 10) / 10
      }
    }
    new MutationObserver((mutations) => {
      if (window.__motionMountedAt !== null) return
      for (const mutation of mutations) {
        for (const node of Array.from(mutation.addedNodes)) recordMount(node)
      }
    }).observe(document, { childList: true, subtree: true })
    const nameOf = (animation: Animation): string => {
      const named = animation as Animation & { animationName?: string; transitionProperty?: string }
      try {
        return named.animationName ?? named.transitionProperty ?? ""
      } catch {
        return ""
      }
    }
    const sample = (): void => {
      const state = document.querySelector(
        'table [data-testid="loading-state"]',
      ) as HTMLElement | null
      if (state) {
        const spin = state.querySelector(".spin") as HTMLElement | null
        const skeleton = state.querySelector(".load-b") as HTMLElement | null
        const animations = state.getAnimations({ subtree: true })
        const byName = new Map<string, Animation>()
        for (const animation of animations) byName.set(nameOf(animation), animation)
        const timeOf = (name: string): number | null => {
          const current = byName.get(name)?.currentTime
          return typeof current === "number" ? Math.round(current * 10) / 10 : null
        }
        const opacity = Number(getComputedStyle(state).opacity)
        frames.push({
          t: Math.round(performance.now() * 10) / 10,
          opacity,
          visible: opacity > 0.01,
          spinPlayState: spin ? getComputedStyle(spin).animationPlayState : null,
          skeletonPlayState: skeleton ? getComputedStyle(skeleton).animationPlayState : null,
          spinName: spin ? getComputedStyle(spin).animationName : null,
          skeletonName: skeleton ? getComputedStyle(skeleton).animationName : null,
          running: animations.filter((item) => item.playState === "running").map(nameOf),
          paused: animations.filter((item) => item.playState === "paused").map(nameOf),
          spinTime: timeOf("sp"),
          skeletonTime: timeOf("load-b-shift"),
        })
      }
      requestAnimationFrame(sample)
    }
    requestAnimationFrame(sample)
  })
}

const readFrames = async (page: Page): Promise<LoadingFrame[]> => {
  const frames = await page.evaluate(() => window.__motionFrames ?? [])
  return frames
}

const waitForTasks = async (page: Page): Promise<void> => {
  await expect(page.getByTestId("data-row").first()).toBeVisible()
}

/* ------------------------------------------------------------------ *
 * M1：上一态为空态的四张首页卡，回访刷新在途仍保持空态
 * ------------------------------------------------------------------ */

const futureContest = {
  id: "0192f0c4-0000-7500-8000-0000000c0101",
  platform: "CODEFORCES",
  external_contest_id: "motion-cal-1",
  title: "回访后的固定赛程",
  url: "https://example.com/motion-calendar/1",
  start_at: "2099-01-03T11:00:00Z",
  end_at: "2099-01-03T13:00:00Z",
  duration_seconds: 7200,
  phase: "UPCOMING",
}

const emptyPage = (url: URL) => ({
  items: [],
  self: url.pathname + url.search,
  first: url.pathname + url.search,
  prev: null,
  next: null,
  last: "",
})

const emptySubmissions = (url: URL) => ({
  items: [],
  availability: { history_available: true, excluded_platforms: [] },
  self: url.pathname + url.search,
  first: url.pathname + url.search,
  prev: null,
  next: null,
  last: "",
})

const emptyRankings = (url: URL) => ({
  items: [],
  scope: "GLOBAL",
  period: "CAREER",
  generated_at: "2026-12-08T03:00:00Z",
  expires_at: "2026-12-08T04:00:00Z",
  self: url.pathname + url.search,
  first: url.pathname + url.search,
  prev: null,
  next: null,
  last: "",
})

const EMPTY_CARDS = ["home-announcements", "home-submissions", "home-ranking"] as const
const FOUR_CARDS = ["home-contests", ...EMPTY_CARDS] as const

test("首页空态回访：刷新在途保持空态、不闪 LoadingState，响应到达后四卡更新", async ({ page }) => {
  await installApiMocks(page, "student")
  const counts = { contests: 0, submissions: 0, bulletins: 0, rankings: 0 }
  const gate = deferred<void>()
  let holding = false
  const waitWhileHolding = async (): Promise<void> => {
    if (holding) await gate.promise
  }

  await page.route(
    (url) => url.pathname === "/api/contest-calendar",
    async (route: Route) => {
      counts.contests += 1
      const url = new URL(route.request().url())
      if (counts.contests === 1) {
        await route.fulfill(jsonResponse(200, emptyPage(url)))
        return
      }
      await waitWhileHolding()
      await route.fulfill(jsonResponse(200, { ...emptyPage(url), items: [futureContest] }))
    },
  )
  await page.route(
    (url) => url.pathname === "/api/submissions",
    async (route: Route) => {
      counts.submissions += 1
      if (counts.submissions === 1) {
        await route.fulfill(jsonResponse(200, emptySubmissions(new URL(route.request().url()))))
        return
      }
      await waitWhileHolding()
      await route.fallback()
    },
  )
  await page.route(
    (url) => url.pathname === "/api/bulletins",
    async (route: Route) => {
      counts.bulletins += 1
      if (counts.bulletins === 1) {
        await route.fulfill(jsonResponse(200, emptyPage(new URL(route.request().url()))))
        return
      }
      await waitWhileHolding()
      await route.fallback()
    },
  )
  await page.route(
    (url) => url.pathname === "/api/rankings",
    async (route: Route) => {
      counts.rankings += 1
      if (counts.rankings === 1) {
        await route.fulfill(jsonResponse(200, emptyRankings(new URL(route.request().url()))))
        return
      }
      await waitWhileHolding()
      await route.fallback()
    },
  )

  await page.goto("/")
  await expect(page.getByTestId("home-dashboard-metrics")).toBeVisible()
  await expect(page.getByTestId("home-heatmap-grid")).toBeVisible()
  await expect(page.getByTestId("home-contests-calendar")).toBeVisible()
  for (const testid of EMPTY_CARDS) {
    await expect(page.getByTestId(testid).getByTestId("empty-state")).toBeVisible()
  }
  await expect(page.getByTestId("loading-state")).toHaveCount(0)
  expect(counts).toEqual({ contests: 1, submissions: 1, bulletins: 1, rankings: 1 })

  // 回到首页前装上监视器：只统计四张首页卡内新挂载的 LoadingState（其它页面的加载态不算）
  await page.evaluate(() => {
    const cardSelector =
      '[data-testid="home-contests"], [data-testid="home-announcements"], [data-testid="home-submissions"], [data-testid="home-ranking"]'
    window.__loadingAdds = 0
    new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        for (const node of Array.from(mutation.addedNodes)) {
          if (!(node instanceof Element)) continue
          const states = [
            ...(node.matches('[data-testid="loading-state"]') ? [node] : []),
            ...Array.from(node.querySelectorAll('[data-testid="loading-state"]')),
          ]
          for (const state of states) {
            if (state.closest(cardSelector)) {
              window.__loadingAdds = (window.__loadingAdds ?? 0) + 1
            }
          }
        }
      }
    }).observe(document.body, { childList: true, subtree: true })
  })

  await clickNav(page, "/me/profile")
  holding = true
  await clickNav(page, "/")
  await expect(page.getByTestId("home-contests-calendar")).toBeVisible()
  for (const testid of EMPTY_CARDS) {
    await expect(page.getByTestId(testid).getByTestId("empty-state")).toBeVisible()
  }
  await expect.poll(() => counts.contests).toBeGreaterThanOrEqual(2)
  await expect.poll(() => counts.submissions).toBeGreaterThanOrEqual(2)
  await expect.poll(() => counts.bulletins).toBeGreaterThanOrEqual(2)
  await expect.poll(() => counts.rankings).toBeGreaterThanOrEqual(2)

  for (const testid of FOUR_CARDS) {
    await expect(
      page.getByTestId(testid).locator('[aria-busy="true"]'),
      testid + " 刷新在途应标记 aria-busy",
    ).toHaveCount(1)
  }

  // 受控等待：必须跨过 300ms 揭示阈值，才能证明空态回访刷新在途时 LoadingState 始终不挂载
  await page.waitForTimeout(450)
  await expect(page.getByTestId("home-contests-calendar")).toBeVisible()
  for (const testid of EMPTY_CARDS) {
    await expect(page.getByTestId(testid).getByTestId("empty-state")).toBeVisible()
  }
  await expect(page.getByTestId("loading-state")).toHaveCount(0)
  expect(await page.evaluate(() => window.__loadingAdds), "刷新期间不应挂载 LoadingState").toBe(0)

  gate.resolve()
  await expect(page.getByTestId("home-contests-list")).toBeVisible()
  await expect(page.getByTestId("home-contest-row")).toHaveCount(1)
  await expect(page.getByTestId("home-contest-row")).toContainText("回访后的固定赛程")
  await expect(page.getByTestId("home-submission-row").first()).toBeVisible()
  await expect(page.getByTestId("home-announcement-row").first()).toBeVisible()
  await expect(page.getByTestId("home-ranking-row").first()).toBeVisible()
  for (const testid of EMPTY_CARDS) {
    await expect(page.getByTestId(testid).getByTestId("empty-state")).toHaveCount(0)
  }
  await expect(page.getByTestId("loading-state")).toHaveCount(0)
  for (const testid of FOUR_CARDS) {
    await expect(page.getByTestId(testid).locator('[aria-busy="true"]')).toHaveCount(0)
  }
})

/* ------------------------------------------------------------------ *
 * M3：prefers-reduced-motion 全站兜底
 * ------------------------------------------------------------------ */

test.describe("prefers-reduced-motion: reduce", () => {
  test.use({ reducedMotion: "reduce" })

  test("LoadingState 的 spinner/skeleton 停用：隐藏期与揭示后都没有 running 动画", async ({
    page,
  }) => {
    await observeLoadingAnimation(page)
    await installApiMocks(page, "student")
    await page.route(
      (url) => url.pathname === "/api/tasks",
      async (route) => {
        await delay(800)
        await route.fallback()
      },
    )
    await page.goto("/tasks")
    const loading = page.locator('table [data-testid="loading-state"]')
    await expect(loading).toHaveCount(1)
    await page.waitForFunction(() => {
      const state = document.querySelector(
        'table [data-testid="loading-state"]',
      ) as HTMLElement | null
      return !!state && Number(getComputedStyle(state).opacity) > 0.5
    })
    const visible = await loading.evaluate((element) => {
      const spin = element.querySelector(".spin") as HTMLElement | null
      const skeleton = element.querySelector(".load-b") as HTMLElement | null
      const animations = element.getAnimations({ subtree: true })
      return {
        matchReduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
        opacity: Number(getComputedStyle(element).opacity),
        spinName: spin ? getComputedStyle(spin).animationName : null,
        skeletonName: skeleton ? getComputedStyle(skeleton).animationName : null,
        running: animations.filter((item) => item.playState === "running").length,
      }
    })
    expect(visible.matchReduce).toBe(true)
    expect(visible.opacity).toBeGreaterThan(0.5)
    expect(visible.spinName).toBe("none")
    expect(visible.skeletonName).toBe("none")
    expect(visible.running, "reduce 下揭示后的 LoadingState 也不应有运行动画").toBe(0)

    await waitForTasks(page)
    await expect(page.getByTestId("loading-state")).toHaveCount(0)
    const frames = await readFrames(page)
    expect(frames.length).toBeGreaterThan(0)
    expect(
      frames.some((frame) => !frame.visible),
      "应采到隐藏阶段",
    ).toBe(true)
    expect(
      frames.some((frame) => frame.visible),
      "应采到已揭示阶段",
    ).toBe(true)
    expect(frames.filter((frame) => frame.running.length > 0)).toEqual([])
    expect(
      frames.every((frame) => frame.spinName === "none" && frame.skeletonName === "none"),
    ).toBe(true)
  })

  test("390 抽屉一帧到位无中间位置；桌面侧栏与按钮过渡近零，hover 颜色反馈保留", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await installApiMocks(page, "student")
    await page.goto("/")
    await expect(page.getByTestId("home-dashboard-metrics")).toBeVisible()
    await nextPaint(page)
    const drawer = await page.evaluate(async () => {
      const sidebar = document.querySelector('[data-testid="app-sidebar"]') as HTMLElement
      const trigger = document.querySelector('[data-testid="sidebar-hamburger"]') as HTMLElement
      const beforeStyle = getComputedStyle(sidebar)
      const round = (value: number): number => Math.round(value * 100) / 100
      const before = {
        left: round(sidebar.getBoundingClientRect().left),
        transitionDuration: beforeStyle.transitionDuration,
      }
      trigger.click()
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
      const samples: number[] = []
      const start = performance.now()
      await new Promise<void>((resolve) => {
        const tick = (): void => {
          samples.push(round(sidebar.getBoundingClientRect().left))
          if (performance.now() - start < 260) requestAnimationFrame(tick)
          else resolve()
        }
        requestAnimationFrame(tick)
      })
      return {
        matchReduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
        before,
        samples,
        afterLeft: round(sidebar.getBoundingClientRect().left),
      }
    })
    expect(drawer.matchReduce).toBe(true)
    expect(drawer.before.left).toBeLessThan(-100)
    expect(drawer.afterLeft).toBe(0)
    expect(maxDurationSeconds(drawer.before.transitionDuration)).toBeLessThanOrEqual(0.001)
    expect(drawer.samples.length).toBeGreaterThan(3)
    expect(
      drawer.samples.filter((left) => left < 0 && left > -100),
      "reduce 下不应出现滑出的中间位置",
    ).toEqual([])
    expect(
      drawer.samples.every((left) => left === 0),
      "抽屉应一帧到位",
    ).toBe(true)

    // 桌面侧栏宽度 / 按钮 / 表格行的过渡时长同样近零（重新加载以离开抽屉状态）
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/rank")
    await expect(page.getByTestId("data-row").first()).toBeVisible()
    await nextPaint(page)
    const controls = await page.evaluate(() => {
      const read = (selector: string) => {
        const element = document.querySelector(selector) as HTMLElement | null
        if (!element) return null
        const style = getComputedStyle(element)
        return {
          transitionProperty: style.transitionProperty,
          transitionDuration: style.transitionDuration,
          animationName: style.animationName,
        }
      }
      return {
        matchReduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
        sidebar: read('[data-testid="app-sidebar"]'),
        refresh: read('[data-testid="rank-refresh"]'),
        row: read('[data-testid="data-row"]'),
      }
    })
    expect(controls.matchReduce).toBe(true)
    for (const [name, control] of [
      ["sidebar", controls.sidebar],
      ["refresh", controls.refresh],
      ["row", controls.row],
    ] as const) {
      expect(control, name + " 应存在").not.toBeNull()
      expect(
        maxDurationSeconds(control?.transitionDuration ?? "0s"),
        name + " 的过渡应为近零时长",
      ).toBeLessThanOrEqual(0.001)
    }

    // 颜色反馈仍即时生效，且没有留下运行中的过渡
    const button = page.getByTestId("rank-refresh")
    const baseColor = await button.evaluate((element) => getComputedStyle(element).borderTopColor)
    await button.hover()
    await expect
      .poll(() => button.evaluate((element) => getComputedStyle(element).borderTopColor))
      .not.toBe(baseColor)
    expect(
      await button.evaluate(
        (element) => element.getAnimations().filter((a) => a.playState === "running").length,
      ),
    ).toBe(0)
  })
})

/* ------------------------------------------------------------------ *
 * M4：隐藏（未揭示）LoadingState 不运行无限动画
 * ------------------------------------------------------------------ */

test("正常动态：LoadingState 未满 300ms 时 spinner/skeleton 暂停，揭示后才 running", async ({
  page,
}) => {
  await observeLoadingAnimation(page)
  await installApiMocks(page, "student")
  await page.route(
    (url) => url.pathname === "/api/tasks",
    async (route) => {
      await delay(900)
      await route.fallback()
    },
  )
  await page.goto("/tasks")
  const loading = page.locator('table [data-testid="loading-state"]')
  await expect(loading).toHaveCount(1)
  await page.waitForFunction(() => {
    const state = document.querySelector(
      'table [data-testid="loading-state"]',
    ) as HTMLElement | null
    return !!state && Number(getComputedStyle(state).opacity) > 0.5
  })
  await waitForTasks(page)
  await expect(page.getByTestId("loading-state")).toHaveCount(0)

  const frames = await readFrames(page)
  expect(frames.length, "应逐帧采到 LoadingState").toBeGreaterThan(4)
  const hidden = frames.filter((frame) => !frame.visible)
  const visible = frames.filter((frame) => frame.visible)
  expect(hidden.length, "应采到 300ms 前的隐藏阶段").toBeGreaterThan(0)
  expect(visible.length, "应采到揭示后的阶段").toBeGreaterThan(0)

  for (const frame of hidden) {
    expect(frame.running, "隐藏期不应有运行动画").toEqual([])
    expect(frame.spinPlayState).toBe("paused")
    expect(frame.skeletonPlayState).toBe("paused")
  }
  const mountedAt = await page.evaluate(() => window.__motionMountedAt ?? null)
  expect(mountedAt, "应记录 LoadingState 挂载时刻").not.toBeNull()
  if (mountedAt === null) throw new Error("应记录 LoadingState 挂载时刻")
  const firstVisibleAt = visible[0]?.t ?? 0
  expect(firstVisibleAt - mountedAt, "揭示不应早于 300ms（留 50ms 容差）").toBeGreaterThanOrEqual(
    250,
  )
  expect(firstVisibleAt - mountedAt, "揭示应在 300ms 后很快发生").toBeLessThanOrEqual(550)

  const runningFrames = visible.filter(
    (frame) => frame.spinPlayState === "running" && frame.skeletonPlayState === "running",
  )
  expect(runningFrames.length, "揭示后 spinner/skeleton 应恢复 running").toBeGreaterThan(2)
  const firstRunning = runningFrames[0]
  if (!firstRunning) throw new Error("应采到揭示后的 running 帧")
  expect(firstRunning.running).toEqual(expect.arrayContaining(["sp", "load-b-shift"]))
  const lastRunning = runningFrames[runningFrames.length - 1]!
  expect(firstRunning.spinTime).not.toBeNull()
  expect(lastRunning.spinTime).not.toBeNull()
  expect(
    (lastRunning.spinTime ?? 0) - (firstRunning.spinTime ?? 0),
    "揭示后动画时钟应推进",
  ).toBeGreaterThan(50)

  // 正常动态偏好未受影响：侧栏过渡仍声明了非零时长
  const sidebarDuration = await page.evaluate(
    () =>
      getComputedStyle(document.querySelector('[data-testid="app-sidebar"]') as HTMLElement)
        .transitionDuration,
  )
  expect(maxDurationSeconds(sidebarDuration)).toBeGreaterThan(0.05)
})

test("正常动态：300ms 内完成的请求，隐藏 LoadingState 的动画全程不 running", async ({ page }) => {
  await observeLoadingAnimation(page)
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

  const frames = await readFrames(page)
  expect(frames.length, "100ms 延迟内应至少采到几帧").toBeGreaterThan(0)
  expect(
    frames.filter((frame) => frame.visible),
    "100ms 响应下 LoadingState 不应可见",
  ).toEqual([])
  for (const frame of frames) {
    expect(frame.running).toEqual([])
    expect(frame.spinPlayState).toBe("paused")
    expect(frame.skeletonPlayState).toBe("paused")
  }
})
