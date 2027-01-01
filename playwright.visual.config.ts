import { defineConfig, devices } from "@playwright/test"

/**
 * 视觉回归 + 可访问性回归配置（W6-02/03/05）。
 *
 * 与 playwright.config.ts 的关系：
 * - 原配置服务「链路 e2e」（真后端 + 一次性库），本配置服务「页面视觉/a11y」；
 * - 两者 testDir 不同（./e2e vs ./e2e/visual），互不影响，不要合并。
 *
 * 为什么用 vite dev + page.route：视觉回归只需要前端页面，API 由 e2e/visual/mocks.ts
 * 在浏览器层拦截 /api/** 提供固定 fixture，不依赖后端、数据库与 seed。
 *
 * 运行：
 *   npx playwright test -c playwright.visual.config.ts            # 全部（通用池 + timing 池，4 项目）
 *   npx playwright test -c playwright.visual.config.ts --project=desktop --project=mobile
 *   npx playwright test -c playwright.visual.config.ts --list     # 只枚举（本地无浏览器时用）
 *
 * 口径：只跑溢出 / 宽内容越界 / pageerror / 5xx / axe，不做像素截图，也不生成基线。
 *
 * 项目划分：
 * - desktop / mobile：通用并发池（路由×主题×视口走查、axe、PDF、验收截图等）；
 *   CI 按 shard 拆到多个 runner，每片 4 workers。
 * - timing-desktop / timing-mobile：依赖真实计时/动画阈值（300ms 揭示、rAF 采样）的 spec，
 *   单独成项目，CI 用独立 job `--workers=1` 执行，避免共享 vCPU 下计时抖动造成的假红。
 */
const PORT = 4173
const baseURL = "http://127.0.0.1:" + PORT

/** 计时/动画阈值敏感的 spec：单独放进 timing-* 项目，不混入通用并发池与分片。 */
const TIMING_SPECS = [
  "**/loading-state.spec.ts",
  "**/motion-stability.spec.ts",
  "**/first-screen-stability.spec.ts",
  "**/page-switch.spec.ts",
]

export default defineConfig({
  testDir: "./e2e/visual",
  // 路由 × 主题 × 视口彼此独立，并行跑缩短浏览器任务；CI 固定 4 并发控制共享 runner 负载。
  fullyParallel: true,
  workers: process.env.CI ? 4 : undefined,
  retries: 0,
  timeout: 90_000,

  expect: {
    timeout: 15_000,
  },

  reporter: [["list"], ["html", { open: "never" }]],

  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "off",
    locale: "zh-CN",
    timezoneId: "Asia/Shanghai",
    colorScheme: "light",
  },

  webServer: {
    // 只起前端；/api 不会真的出网（page.route 在浏览器层拦截）。
    command: "npx vite --port " + PORT + " --strictPort --host 127.0.0.1",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    stdout: "pipe",
    stderr: "pipe",
  },

  projects: [
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
      testIgnore: TIMING_SPECS,
    },
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: false,
        hasTouch: false,
      },
      // 这些 spec 自己在用例内设置 1440/390（或创建独立 context），无需在双 project 重复执行：
      // home-layout / task-layout / rank-beauty / training-heatmap / acceptance-screens 显式
      // setViewportSize；report-pdf 走打印媒体 A4 与语义断言，不依赖 project 视口，390 屏幕布局
      // 由 visual.spec 的 content-reports 覆盖。
      // timing 类 spec 统一由 timing-* 项目按桌面/移动视口各跑一遍。
      testIgnore: [
        "**/home-layout.spec.ts",
        "**/task-layout.spec.ts",
        "**/rank-beauty.spec.ts",
        "**/training-heatmap.spec.ts",
        "**/acceptance-screens.spec.ts",
        "**/report-pdf.spec.ts",
        ...TIMING_SPECS,
      ],
    },
    {
      name: "timing-desktop",
      testMatch: TIMING_SPECS,
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
    {
      name: "timing-mobile",
      testMatch: TIMING_SPECS,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: false,
        hasTouch: false,
      },
    },
  ],
})
