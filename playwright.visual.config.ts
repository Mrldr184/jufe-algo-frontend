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
 *   npx playwright test -c playwright.visual.config.ts            # 全部（2 viewport）
 *   npx playwright test -c playwright.visual.config.ts --project=desktop
 *   npx playwright test -c playwright.visual.config.ts --list     # 只枚举（本地无浏览器时用）
 *
 * 基线：首次运行缺失的截图会生成（updateSnapshots: missing），不会首跑即红；
 * 生成后把 e2e/visual/visual.spec.ts-snapshots/ 提交进仓，之后才具备比对能力。
 */
const PORT = 4173
const baseURL = "http://127.0.0.1:" + PORT

export default defineConfig({
  testDir: "./e2e/visual",
  // 截图基线按项目名分目录（desktop / mobile），串行执行避免开发服务器负载抖动。
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,

  expect: {
    timeout: 15_000,
    toHaveScreenshot: {
      // 允许 1% 像素差异：字体渲染/抗锯齿在 CI 与本地会有微小差别。
      maxDiffPixelRatio: 0.01,
      animations: "disabled",
      caret: "hide",
    },
  },
  // 缺失基线先生成（否则首次 CI 必红）；基线入库后对比才生效。
  updateSnapshots: "missing",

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
    },
    {
      name: "mobile",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 390, height: 844 },
        isMobile: false,
        hasTouch: false,
      },
    },
  ],
})
