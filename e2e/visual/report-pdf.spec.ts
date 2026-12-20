/**
 * 导出 PDF（原生打印）真 PDF 回归：Playwright page.pdf() 生成真 PDF，再用 poppler 的
 * pdfinfo / pdftotext / pdffonts / pdfimages 检查。CI 安装 poppler-utils、fonts-noto-cjk；
 * 缺少工具直接失败，不 skip、不用 mock 文本代替 PDF。
 *
 * 覆盖：月报 33 段全量（长表 25 行全量 + 最右列 + 重复表头、SERIES 31 天每日表）、
 * 周报 32 段（无提交星期分布）、全空月/周报、三主题白底归一、页眉页码、字体嵌入与可搜索文本、
 * 无导航/控件、导出文件名 document.title 与 afterprint 恢复、刷新更新期按钮禁用。
 */
import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { expect, test, type Page, type TestInfo } from "@playwright/test"
import { installApiMocks } from "./mocks"
import {
  PERIOD_REPORT_VISUAL,
  PERIOD_REPORT_VISUAL_ALL_EMPTY,
  PERIOD_REPORT_VISUAL_ALL_EMPTY_WEEK,
  PERIOD_REPORT_VISUAL_LEGACY_SENTINEL,
  PERIOD_REPORT_VISUAL_WEEK,
} from "./reportMocks"

declare global {
  interface Window {
    __printTitles?: string[]
  }
}

interface FixtureSection {
  key: string
  title: string
  kind: string
  status: string
  /** deprecated 兼容占位：真实响应恒 null，仅 comment 被展示 */
  note: string | null
  comment: string
  series?: ReadonlyArray<{ date: string }>
}

interface ReportFixture {
  period: string
  anchor_date: string
  /** deprecated 兼容占位：真实响应恒 [] */
  notes: string[]
  sections: ReadonlyArray<FixtureSection>
}

const FULL_MONTH: ReportFixture = PERIOD_REPORT_VISUAL
const FULL_WEEK: ReportFixture = PERIOD_REPORT_VISUAL_WEEK
const EMPTY_MONTH: ReportFixture = PERIOD_REPORT_VISUAL_ALL_EMPTY
const EMPTY_WEEK: ReportFixture = PERIOD_REPORT_VISUAL_ALL_EMPTY_WEEK
const LEGACY_SENTINEL: ReportFixture = PERIOD_REPORT_VISUAL_LEGACY_SENTINEL

const squeeze = (text: string): string => text.replace(/\s+/g, "")
const countOccurrences = (text: string, needle: string): number => text.split(needle).length - 1

const runTool = (command: string, args: string[]): string =>
  String(
    execFileSync(command, args, {
      encoding: "utf8",
      maxBuffer: 32 * 1024 * 1024,
    }),
  )

interface ParsedPdf {
  info: string
  fonts: string
  images: string
  pages: number
  pageSize: string
  title: string
  text: string
  flat: string
  pageTexts: string[]
}

/** 测试输出目录里的 PDF 路径；确保父目录存在（输出版本跨项目同名时由调用方加 project 后缀）。 */
const pdfOutputPath = (testInfo: TestInfo, fileName: string): string => {
  const pdfPath = testInfo.outputPath(fileName)
  mkdirSync(dirname(pdfPath), { recursive: true })
  return pdfPath
}

/** 调 poppler 读真 PDF；同时把 pdftotext 文本写到同目录 sidecar，随 CI artifact 上传供核对。 */
const readPdf = (pdfPath: string): ParsedPdf => {
  const info = runTool("pdfinfo", [pdfPath])
  const fonts = runTool("pdffonts", [pdfPath])
  const images = runTool("pdfimages", ["-list", pdfPath])
  const text = runTool("pdftotext", ["-layout", pdfPath, "-"])
  writeFileSync(pdfPath.replace(/\.pdf$/, ".txt"), text, "utf8")
  writeFileSync(pdfPath.replace(/\.pdf$/, ".fonts.txt"), fonts, "utf8")
  writeFileSync(pdfPath.replace(/\.pdf$/, ".images.txt"), images, "utf8")
  const pages = Number(/^Pages:\s+(\d+)/m.exec(info)?.[1] ?? Number.NaN)
  const pageSize = /^Page size:\s*(.+)$/m.exec(info)?.[1]?.trim() ?? ""
  const title = /^Title:\s*(.*)$/m.exec(info)?.[1]?.trim() ?? ""
  return { info, fonts, images, pages, pageSize, title, text, flat: squeeze(text), pageTexts: [] }
}

const FORBIDDEN_IN_PDF = [
  "Asia/Shanghai",
  "报告生成时间",
  "比较：",
  "不含平台：",
  "稍后刷新",
  "时间窗统计不含力扣",
  "查看每日数据表",
  "导出 PDF",
  "定位日期",
  "上一期",
  "下一期",
  "回到本期",
  "刷新",
  "展开全部",
  "收起",
  "加载失败",
  "正在汇总",
  "Application error",
  "暂无数据",
  // deprecated note/notes 哨兵（真实响应恒空，但即使回传非空也绝不能进 PDF）
  "旧口径",
  "旧全局",
]

/** 公共断言：A4 纵向、全段标题与 comment 恰一次且顺序一致、无屏幕文字、每页页码/页眉、字体嵌入、无整页位图。 */
const assertCommonPdf = (
  pdfPath: string,
  fixture: ReportFixture,
  exportTitle?: string,
): ParsedPdf => {
  const pdf = readPdf(pdfPath)
  expect(pdf.pages, "pdfinfo 应给出页数").toBeGreaterThan(0)
  expect(pdf.pageSize, "纸张应为 A4").toContain("A4")
  const dims = /([\d.]+)\s+x\s+([\d.]+)/.exec(pdf.pageSize)
  expect(dims, "pdfinfo 未给出页面尺寸：" + pdf.pageSize).not.toBeNull()
  expect(Number(dims![1]), "A4 纵向：宽小于高").toBeLessThan(Number(dims![2]))
  if (exportTitle && pdf.title) {
    expect(pdf.title, "PDF Title 应等于导出时的 document.title").toContain(exportTitle)
  }

  const flat = pdf.flat
  for (const section of fixture.sections) {
    expect(flat, "PDF 缺少段标题：" + section.title).toContain(squeeze(section.title))
    const needle = squeeze(section.comment)
    expect(countOccurrences(flat, needle), "comment 应恰出现一次：" + section.comment).toBe(1)
  }
  let cursor = -1
  for (const section of fixture.sections) {
    const at = flat.indexOf(squeeze(section.comment), cursor + 1)
    expect(at, "comment 顺序应与响应一致：" + section.title).toBeGreaterThan(cursor)
    cursor = at
  }
  for (const forbidden of FORBIDDEN_IN_PDF) {
    expect(flat, "PDF 不应包含屏幕专属/旧小字：" + forbidden).not.toContain(squeeze(forbidden))
  }

  const pageTexts = pdf.text.split("\f")
  // pdftotext 会在每页末尾补换页符（末页后可能有 \f 与换行）：只去掉末尾空段
  while (pageTexts.length > 1 && (pageTexts[pageTexts.length - 1] ?? "").trim() === "")
    pageTexts.pop()
  expect(pageTexts.length, "pdftotext 页数应与 pdfinfo Pages 一致").toBe(pdf.pages)
  for (let index = 0; index < pageTexts.length; index += 1) {
    const pageFlat = squeeze(pageTexts[index] ?? "")
    expect(pageFlat, `第 ${index + 1} 页缺少页码`).toContain(
      squeeze(`第 ${index + 1} 页 / 共 ${pdf.pages} 页`),
    )
    if (index === 0) {
      expect(pageFlat, "第 1 页不应重复运行页眉").not.toContain(squeeze("JUFE Algo · 周期报告"))
    } else {
      expect(pageFlat, `第 ${index + 1} 页缺少运行页眉`).toContain(squeeze("JUFE Algo · 周期报告"))
    }
  }

  const fontRows = pdf.fonts
    .split(/\r?\n/)
    .slice(2)
    .filter((line) => line.trim() !== "")
  const embedded = fontRows.filter((line) =>
    /\s+yes\s+(?:yes|no)\s+(?:yes|no)\s+\d+\s+\d+\s*$/.test(line),
  )
  expect(embedded.length, "pdffonts 应有嵌入字体：\n" + pdf.fonts).toBeGreaterThan(0)
  expect(
    embedded.some((line) =>
      /Noto|CJK|Han|Hei|Song|YaHei|PingFang|WenQuanYi|SimSun|Source/i.test(line),
    ),
    "应嵌入中文字体：\n" + pdf.fonts,
  ).toBe(true)

  const imageRows = pdf.images
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^\d+\s+\d+\s+/.test(line))
    .map((line) => {
      const parts = line.split(/\s+/)
      return { width: Number(parts[3]), height: Number(parts[4]) }
    })
  const fullPageImages = imageRows.filter((item) => item.width * item.height > 120_000)
  expect(fullPageImages, "PDF 不应是整页位图/截图：\n" + pdf.images).toEqual([])

  return { ...pdf, pageTexts }
}

const MEMBER_TITLE = "成员一览"

const openReport = async (page: Page, fixture: ReportFixture, path: string): Promise<void> => {
  await page.emulateMedia({ media: "screen" })
  await installApiMocks(page, "admin", { periodReport: fixture })
  await page.goto(path)
  await expect(page.getByTestId("report-summary")).toBeVisible()
  await expect(page.getByTestId("report-section")).toHaveCount(fixture.sections.length)
  await expect(page.getByTestId("report-section-comment")).toHaveCount(fixture.sections.length)
  await expect(page.getByTestId("report-print-head")).toBeHidden()
}

const stubPrint = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    window.__printTitles = []
    window.print = () => {
      window.__printTitles?.push(document.title)
    }
  })
}

const printTitles = async (page: Page): Promise<string[]> =>
  page.evaluate(() => window.__printTitles ?? [])

/** 打印介质下的计算样式：屏幕 chrome 隐藏、报告根/标题区显示、表格与 SERIES 数据表展开。 */
const assertPrintChrome = async (
  page: Page,
  options: { hasTable: boolean; hasSeries: boolean },
): Promise<void> => {
  await page.emulateMedia({ media: "print" })
  const hiddenSelectors = [
    ".sidebar",
    ".hamb",
    ".footer",
    ".page-header",
    '[data-testid="report-controls"]',
    '[data-testid="report-summary"]',
    '[data-testid="report-export"]',
    '[data-testid="report-export-hint"]',
    '[data-testid="report-series-toggle"]',
    '[data-testid="report-table-toggle"]',
    '[data-testid="toast"]',
  ]
  const hidden = await page.evaluate((selectors) => {
    return selectors.map((selector) => {
      const element = document.querySelector(selector)
      return { selector, display: element ? getComputedStyle(element).display : "missing" }
    })
  }, hiddenSelectors)
  for (const item of hidden) {
    if (item.display === "missing") continue
    expect(item.display, "打印时应隐藏：" + item.selector).toBe("none")
  }

  const style = await page.evaluate(() => {
    const displayOf = (selector: string): string => {
      const element = document.querySelector(selector)
      return element ? getComputedStyle(element).display : "missing"
    }
    const styleOf = (selector: string, property: "breakInside" | "overflowX"): string => {
      const element = document.querySelector(selector)
      return element ? getComputedStyle(element)[property] : "missing"
    }
    return {
      root: displayOf(".report-print-root"),
      head: displayOf(".report-print-head"),
      section: displayOf(".report-section"),
      appShell: displayOf(".app-shell"),
      bodyBg: getComputedStyle(document.body).backgroundColor,
      bodyColor: getComputedStyle(document.body).color,
      tableWrapOverflow: styleOf(".report-table .table-wrap", "overflowX"),
      theadDisplay: displayOf(".report-table thead"),
      chartBreak: styleOf(".report-series .chart", "breakInside"),
      seriesTable: displayOf(".report-series .series-table"),
      seriesToggle: displayOf(".report-series .series-toggle"),
      chartBodyOverflow: styleOf(".report-series .chart-body", "overflowX"),
    }
  })
  expect(style.root).not.toBe("none")
  expect(style.head).not.toBe("none")
  expect(style.section).not.toBe("none")
  expect(style.appShell).not.toBe("none")
  expect(style.bodyBg).toBe("rgb(255, 255, 255)")
  expect(style.bodyColor).toBe("rgb(17, 24, 39)")
  if (options.hasTable) {
    expect(style.tableWrapOverflow, "打印时表格不横向滚动/不裁剪").toBe("visible")
    expect(style.theadDisplay, "表头组跨页重复").toBe("table-header-group")
  }
  if (options.hasSeries) {
    expect(style.seriesTable, "每日数据表打印必显").not.toBe("none")
    expect(style.seriesToggle, "查看每日数据表按钮不进 PDF").toBe("none")
    expect(style.chartBreak, "图表整块不拆页").toBe("avoid")
    expect(style.chartBodyOverflow, "柱状图不被横向裁切").toBe("visible")
  }
}

test("月报 33 段全量导出 PDF：长表 25 行全量 + 最右列 + 表头重复、SERIES 31 天每日表、页眉页码、字体嵌入", async ({
  page,
}, testInfo) => {
  let reportRequests = 0
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/admin/period-reports") reportRequests += 1
  })
  await openReport(page, FULL_MONTH, "/content/reports?period=MONTH")
  expect(reportRequests).toBe(1)
  await expect(page).toHaveTitle("周报与月报 · JUFE Algo")
  await expect(page.getByTestId("report-export")).toBeEnabled()
  await expect(page.getByTestId("report-export-hint")).toContainText("另存为 PDF")

  // 段顺序与 comment 与响应一致（DOM）；每段恰一条
  const sectionTexts = await page
    .getByTestId("report-section")
    .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("data-status") ?? ""))
  expect(sectionTexts).toEqual(FULL_MONTH.sections.map((section) => section.status))
  expect(FULL_MONTH.sections.filter((section) => section.status === "EMPTY")).toHaveLength(1)

  // 屏幕：长表 25 行都在 DOM，但默认折叠第 21 行起；展开/收起可用
  const membersIndex = FULL_MONTH.sections.findIndex((section) => section.title === MEMBER_TITLE)
  expect(membersIndex).toBeGreaterThanOrEqual(0)
  const members = page.getByTestId("report-section").nth(membersIndex)
  const memberRows = members.getByTestId("data-row")
  await expect(memberRows).toHaveCount(25)
  const lastRow = memberRows.nth(24)
  await expect(lastRow).toContainText("长表末行-成员-025")
  await expect(lastRow).toContainText("右列-025")
  await expect(lastRow).toBeHidden()
  await expect(memberRows.nth(19)).toBeVisible()
  const tableToggle = members.getByTestId("report-table-toggle")
  await expect(tableToggle).toHaveAttribute("aria-expanded", "false")
  await tableToggle.click()
  await expect(tableToggle).toHaveAttribute("aria-expanded", "true")
  await expect(lastRow).toBeVisible()
  await tableToggle.click()
  await expect(lastRow).toBeHidden()
  await expect(tableToggle).toHaveAttribute("aria-expanded", "false")

  // 屏幕：SERIES 每日数据表默认收起、可点开/再收起（DOM 始终在）
  const seriesIndex = FULL_MONTH.sections.findIndex((section) => section.kind === "SERIES")
  expect(seriesIndex).toBeGreaterThanOrEqual(0)
  const series = page.getByTestId("report-section").nth(seriesIndex)
  const seriesToggle = series.getByTestId("report-series-toggle")
  const seriesTable = series.getByTestId("report-series-table")
  await expect(seriesToggle).toHaveAttribute("aria-expanded", "false")
  await expect(seriesTable).toBeHidden()
  await seriesToggle.click()
  await expect(seriesTable).toBeVisible()
  await expect(seriesToggle).toHaveAttribute("aria-expanded", "true")
  await seriesToggle.click()
  await expect(seriesTable).toBeHidden()

  // 导出：document.title 临时换名 → window.print()；afterprint 恢复；不发新请求
  await stubPrint(page)
  await page.getByTestId("report-export").click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  expect((await printTitles(page))[0]).toBe("JUFE-Algo_月报_2026-12")
  expect(await page.title()).toBe("JUFE-Algo_月报_2026-12")
  expect(reportRequests).toBe(1)

  await assertPrintChrome(page, { hasTable: true, hasSeries: true })
  // 打印态不依赖屏幕展开状态：折叠着的第 25 行与 SERIES 每日表都可见
  await expect(
    page.getByTestId("report-section").nth(membersIndex).getByTestId("data-row"),
  ).toHaveCount(25)
  await expect(lastRow).toBeVisible()
  await expect(series.getByTestId("report-series-table")).toBeVisible()
  await expect(series.getByTestId("report-series-table").getByTestId("data-row")).toHaveCount(31)
  // 长序列打印隐藏柱顶数字（精确值由每日表提供）
  const chartValueDisplay = await series
    .locator(".chart-value")
    .first()
    .evaluate((node) => getComputedStyle(node).display)
  expect(chartValueDisplay).toBe("none")

  const pdfPath = pdfOutputPath(testInfo, "report-pdf-month-full-" + testInfo.project.name + ".pdf")
  await page.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  expect(await page.title()).toBe("周报与月报 · JUFE Algo")
  expect(reportRequests).toBe(1)

  const pdf = assertCommonPdf(pdfPath, FULL_MONTH, "JUFE-Algo_月报_2026-12")
  expect(pdf.pages, "33 段报告应跨多页").toBeGreaterThan(1)

  const flat = pdf.flat
  expect(flat).toContain(squeeze("长表首行-成员-001"))
  expect(flat).toContain(squeeze("长表末行-成员-025"))
  expect(flat).toContain(squeeze("右列-025"))
  expect(flat).toContain(squeeze("最右列"))
  const lastRowPageIndex = pdf.pageTexts.findIndex((pageText) =>
    squeeze(pageText).includes(squeeze("长表末行-成员-025")),
  )
  expect(lastRowPageIndex, "PDF 应包含长表最后一行").toBeGreaterThanOrEqual(0)
  expect(squeeze(pdf.pageTexts[lastRowPageIndex] ?? ""), "长表续页也应重复表头列名").toContain(
    squeeze("最右列"),
  )
  // SERIES 每日数据表全部日期都在 PDF 中（31 天，不依赖点击）
  const seriesSection = FULL_MONTH.sections[seriesIndex]
  const dates = (seriesSection?.series ?? []).map((point) => point.date)
  expect(dates).toHaveLength(31)
  for (const date of dates) {
    expect(flat, "SERIES 每日数据表缺日期：" + date).toContain(squeeze(date))
  }
})

test("周报 32 段导出 PDF：无提交星期分布、7 天 SERIES 每日表、32 条 comment 各一次", async ({
  page,
}, testInfo) => {
  await openReport(page, FULL_WEEK, "/content/reports?period=WEEK")
  expect(FULL_WEEK.sections).toHaveLength(32)
  await expect(page.getByTestId("report-export")).toBeEnabled()
  await expect(
    page.locator('[data-testid="report-section"]', { hasText: "提交星期分布" }),
  ).toHaveCount(0)
  const headText = squeeze((await page.getByTestId("report-print-head").textContent()) ?? "")
  expect(headText).toContain(squeeze("2026-12-07 — 2026-12-13"))

  const seriesIndex = FULL_WEEK.sections.findIndex((section) => section.kind === "SERIES")
  const dates = (FULL_WEEK.sections[seriesIndex]?.series ?? []).map((point) => point.date)
  expect(dates).toHaveLength(7)

  await stubPrint(page)
  await page.getByTestId("report-export").click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  expect((await printTitles(page))[0]).toBe("JUFE-Algo_周报_2026-12-07_2026-12-13")
  await assertPrintChrome(page, { hasTable: true, hasSeries: true })
  const weeklyValueDisplay = await page
    .getByTestId("report-series")
    .locator(".chart-value")
    .first()
    .evaluate((node) => getComputedStyle(node).display)
  expect(weeklyValueDisplay, "周报 7 点保留柱顶数值").not.toBe("none")

  const pdfPath = pdfOutputPath(testInfo, "report-pdf-week-full-" + testInfo.project.name + ".pdf")
  await page.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  expect(await page.title()).toBe("周报与月报 · JUFE Algo")

  const pdf = assertCommonPdf(pdfPath, FULL_WEEK, "JUFE-Algo_周报_2026-12-07_2026-12-13")
  expect(pdf.flat).not.toContain(squeeze("提交星期分布"))
  for (const date of dates) {
    expect(pdf.flat, "周报 SERIES 每日数据表缺日期：" + date).toContain(squeeze(date))
  }
})

test("全空报告导出 PDF：月报 33 段 / 周报 32 段全在，每段标题 + 专属 comment 一次，无占位吞段", async ({
  page,
}, testInfo) => {
  for (const [fixture, path, exportTitle, fileName] of [
    [EMPTY_MONTH, "/content/reports?period=MONTH", "JUFE-Algo_月报_2026-12", "month-empty"],
    [
      EMPTY_WEEK,
      "/content/reports?period=WEEK",
      "JUFE-Algo_周报_2026-12-07_2026-12-13",
      "week-empty",
    ],
  ] as const) {
    await openReport(page, fixture, path)
    await expect(page.getByTestId("empty-state")).toHaveCount(fixture.sections.length)
    await expect(page.locator("table")).toHaveCount(0)
    await expect(
      page.locator(
        '[data-testid="report-metrics"], [data-testid="report-bars"], [data-testid="report-series"]',
      ),
    ).toHaveCount(0)
    const comments = await page.getByTestId("report-section-comment").allTextContents()
    expect(comments).toEqual(fixture.sections.map((section) => section.comment))
    expect(new Set(comments).size).toBe(fixture.sections.length)
    await expect(page.getByTestId("report-export")).toBeEnabled()

    await stubPrint(page)
    await page.getByTestId("report-export").click()
    await expect.poll(async () => (await printTitles(page)).length).toBe(1)
    expect((await printTitles(page))[0]).toBe(exportTitle)
    await assertPrintChrome(page, { hasTable: false, hasSeries: false })

    const pdfPath = pdfOutputPath(
      testInfo,
      "report-pdf-" + fileName + "-" + testInfo.project.name + ".pdf",
    )
    await page.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true })
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
    expect(await page.title()).toBe("周报与月报 · JUFE Algo")

    const pdf = assertCommonPdf(pdfPath, fixture, exportTitle)
    expect(pdf.flat).toContain(squeeze("可统计成员 0 人 · 活跃成员 0 人"))
    expect(pdf.flat).not.toContain(squeeze("不含力扣"))
  }
})

test("三主题打印归一：light / dark / jufe 均为白底深字，PDF 文本结构一致", async ({
  page,
}, testInfo) => {
  await openReport(page, FULL_MONTH, "/content/reports?period=MONTH")
  const texts: string[] = []
  for (const theme of ["light", "dark", "jufe"] as const) {
    await page.evaluate((value) => {
      document.documentElement.dataset.theme = value
    }, theme)
    await page.emulateMedia({ media: "print" })
    const colors = await page.evaluate(() => {
      const rootToken = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim()
      const card = document.querySelector(".report-section")
      return {
        token: rootToken,
        bodyBg: getComputedStyle(document.body).backgroundColor,
        bodyColor: getComputedStyle(document.body).color,
        cardBg: card ? getComputedStyle(card).backgroundColor : "missing",
        htmlScheme: getComputedStyle(document.documentElement).colorScheme,
      }
    })
    expect(colors.token, theme + " 打印 --bg 应为白").toBe("#ffffff")
    expect(colors.bodyBg, theme + " 打印 body 底色应为白").toBe("rgb(255, 255, 255)")
    expect(colors.bodyColor, theme + " 打印正文应为深色").toBe("rgb(17, 24, 39)")
    expect(colors.cardBg, theme + " 打印段卡应为白底").toBe("rgb(255, 255, 255)")
    expect(colors.htmlScheme, theme + " 应固定浅色方案").toContain("light")

    const pdfPath = pdfOutputPath(
      testInfo,
      "report-pdf-theme-" + theme + "-" + testInfo.project.name + ".pdf",
    )
    await page.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true })
    const pdf = readPdf(pdfPath)
    expect(pdf.pages).toBeGreaterThan(0)
    expect(pdf.flat).toContain(squeeze("成员一览"))
    expect(pdf.flat).toContain(squeeze("总览"))
    texts.push(pdf.flat)
  }
  expect(texts[1]).toBe(texts[0])
  expect(texts[2]).toBe(texts[0])
})

test("导出入口状态与访问权限：更新期禁用、点击不发请求；STUDENT 直访 /content/reports 落 /403", async ({
  page,
}) => {
  let reportRequests = 0
  await installApiMocks(page, "admin", { periodReport: PERIOD_REPORT_VISUAL })
  await page.route(
    (url) => url.pathname === "/api/admin/period-reports",
    async (route) => {
      reportRequests += 1
      await new Promise((resolve) => setTimeout(resolve, 1200))
      await route.fulfill({
        status: 200,
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify(PERIOD_REPORT_VISUAL),
      })
    },
  )
  await page.goto("/content/reports?period=MONTH")
  await expect(page.getByTestId("report-export")).toHaveCount(0)
  await expect(page.getByTestId("report-summary")).toBeVisible()
  await expect(page.getByTestId("report-export")).toBeEnabled()
  expect(reportRequests).toBe(1)
  await page.getByTestId("report-refresh").click()
  await expect(page.getByTestId("report-export")).toBeDisabled()
  await expect(page.getByTestId("report-updating")).toBeVisible()
  await expect(page.getByTestId("report-export")).toBeEnabled({ timeout: 10_000 })
  expect(reportRequests).toBe(2)
  await stubPrint(page)
  await page.getByTestId("report-export").click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  expect(reportRequests, "点击导出不应发新请求").toBe(2)
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  expect(await page.title()).toBe("周报与月报 · JUFE Algo")

  const student = await page.context().newPage()
  await installApiMocks(student, "student", { periodReport: PERIOD_REPORT_VISUAL })
  await student.goto("/content/reports?period=MONTH")
  await expect(student).toHaveURL(/\/403/)
  await expect(
    student.getByTestId("no-permission").or(student.locator(".no-permission")),
  ).toBeVisible()
  await expect(student.getByTestId("report-export")).toHaveCount(0)
  await expect(student.getByTestId("report-section")).toHaveCount(0)
  await student.close()
})

test("旧字段哨兵：非空 notes/note 不出现在页面、打印媒体与 PDF 文本中（comment 仍每段一次）", async ({
  page,
}, testInfo) => {
  expect(LEGACY_SENTINEL.notes).toEqual(["旧全局哨兵"])
  expect(LEGACY_SENTINEL.sections.every((section) => section.note === "旧口径哨兵")).toBe(true)
  await openReport(page, LEGACY_SENTINEL, "/content/reports?period=MONTH")
  await expect(page.getByTestId("report-section-comment")).toHaveCount(33)
  const comments = await page.getByTestId("report-section-comment").allTextContents()
  expect(comments).toEqual(LEGACY_SENTINEL.sections.map((section) => section.comment))
  expect(new Set(comments).size).toBe(33)
  const legacyTokens = ["旧全局哨兵", "旧口径哨兵", "null", "[]"]
  const screenText = (await page.getByTestId("report-body").textContent()) ?? ""
  for (const token of legacyTokens) {
    expect(screenText, "屏幕 DOM 不应出现哨兵/空占位字面量：" + token).not.toContain(token)
  }
  await stubPrint(page)
  await page.getByTestId("report-export").click()
  await expect.poll(async () => (await printTitles(page)).length).toBe(1)
  expect((await printTitles(page))[0]).toBe("JUFE-Algo_月报_2026-12")
  await assertPrintChrome(page, { hasTable: true, hasSeries: true })
  const printText = (await page.getByTestId("report-body").textContent()) ?? ""
  for (const token of legacyTokens) {
    expect(printText, "打印媒体 DOM 不应出现哨兵/空占位字面量：" + token).not.toContain(token)
  }
  const pdfPath = pdfOutputPath(
    testInfo,
    "report-pdf-legacy-sentinel-" + testInfo.project.name + ".pdf",
  )
  await page.pdf({ path: pdfPath, printBackground: true, preferCSSPageSize: true })
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")))
  expect(await page.title()).toBe("周报与月报 · JUFE Algo")
  // assertCommonPdf 的 FORBIDDEN_IN_PDF 已含「旧口径」「旧全局」，另逐项核对哨兵与空占位字面量
  const pdf = assertCommonPdf(pdfPath, LEGACY_SENTINEL, "JUFE-Algo_月报_2026-12")
  for (const token of legacyTokens) {
    expect(pdf.flat, "PDF 文本不应出现哨兵/空占位字面量：" + token).not.toContain(squeeze(token))
  }
  expect(pdf.pages).toBeGreaterThan(0)
})
