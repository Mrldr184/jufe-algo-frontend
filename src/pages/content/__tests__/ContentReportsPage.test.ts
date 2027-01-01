/**
 * 内容管理周报/月报页（/content/reports）：URL state、自动/切换/翻页/刷新请求、全量 section 渲染、
 * 错误与权限、长表展开、comment 单次渲染、全空报告、导出 PDF 的标题/文件名/打印钩子。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter, type Router } from "vue-router"
import { delay, http, type HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { json, problemResponse } from "@/test/msw/handlers"
import ContentReportsPage from "@/pages/content/reports/ContentReportsPage.vue"
import {
  ALL_SECTION_DEFS,
  MONTH_SECTION_COUNT,
  WEEK_SECTION_COUNT,
  buildAllEmptyPeriodReport,
  buildPeriodReport,
} from "@/test/msw/periodReportFixture"
import type { PeriodReport } from "@/features/admin-ops"

const TODAY_ISO = "2026-12-19T10:00:00Z"
const DEFAULT_DOCUMENT_TITLE = "周报与月报 · JUFE Algo"
const PLATFORM_LABELS: Record<string, string> = { LEETCODE: "力扣" }

const buildRouter = async (path = "/content/reports"): Promise<Router> => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/dashboard", name: "AdminHome", component: { template: "<div />" } },
      { path: "/content/reports", name: "ContentReports", component: { template: "<div />" } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return router
}

const mountPage = (router: Router) =>
  mount(ContentReportsPage, {
    attachTo: document.body,
    global: { plugins: [router], stubs: { "font-awesome-icon": true } },
  })

interface ReportCall {
  period: string | null
  anchor: string | null
}

interface ServeOptions {
  make?: (call: ReportCall, index: number) => HttpResponse | Promise<HttpResponse>
}

const serveReports = (options: ServeOptions = {}): ReportCall[] => {
  const calls: ReportCall[] = []
  server.use(
    http.get("/api/admin/period-reports", async ({ request }) => {
      const url = new URL(request.url)
      const call: ReportCall = {
        period: url.searchParams.get("period"),
        anchor: url.searchParams.get("anchor"),
      }
      const index = calls.length
      calls.push(call)
      if (options.make) return options.make(call, index)
      const kind = call.period === "MONTH" ? "MONTH" : "WEEK"
      return json(buildPeriodReport(kind, call.anchor ?? undefined))
    }),
  )
  return calls
}

const waitForReport = async (
  wrapper: ReturnType<typeof mountPage>,
  titlePart?: string,
): Promise<void> => {
  await vi.waitFor(() => expect(wrapper.find('[data-testid="report-summary"]').exists()).toBe(true))
  if (titlePart) {
    await vi.waitFor(() =>
      expect(wrapper.get('[data-testid="report-summary"]').text()).toContain(titlePart),
    )
  }
}

const sectionCards = (wrapper: ReturnType<typeof mountPage>) =>
  wrapper.findAll('[data-testid="report-section"]')

const countOccurrences = (text: string, needle: string): number => text.split(needle).length - 1

const WEEK_FIXTURE = buildPeriodReport("WEEK")
const fixtureRows = (key: string) =>
  WEEK_FIXTURE.sections.find((section) => section.key === key)?.rows ?? []

describe("管理员周报/月报页", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(TODAY_ISO))
  })

  afterEach(() => {
    vi.useRealTimers()
    document.title = ""
  })

  it("默认进入自动请求 WEEK（无 anchor）并展示领导版报告头与全部 30 个 section", async () => {
    const calls = serveReports()
    const router = await buildRouter()
    const wrapper = mountPage(router)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="report-export"]').exists()).toBe(false)
    await waitForReport(wrapper, "2026-12-14")
    expect(calls).toEqual([{ period: "WEEK", anchor: null }])
    expect(wrapper.get('[data-testid="crumb-current"]').text().trim().length).toBeGreaterThan(0)
    expect(wrapper.find('a[href="/dashboard"]').exists()).toBe(false)
    const summary = wrapper.get('[data-testid="report-summary"]')
    const body = wrapper.get('[data-testid="report-body"]')
    expect(body.attributes("data-period")).toBe("WEEK")
    expect(body.attributes("data-complete")).toBe("false")
    const windowText = wrapper.get('[data-testid="report-window"]').text()
    expect(windowText).toContain("2026-12-14")
    expect(windowText).toContain("2026-12-20")
    expect(windowText).toContain("2026-12-19 18:05")
    const comparisonText = wrapper.get('[data-testid="report-comparison"]').text()
    expect(comparisonText).toContain("2026-12-07")
    expect(comparisonText).toContain("2026-12-12")
    const scopeText = wrapper.get('[data-testid="report-scope"]').text()
    expect(scopeText).toContain(String(WEEK_FIXTURE.scope.eligible_members))
    expect(scopeText).toContain(String(WEEK_FIXTURE.scope.active_members))
    expect(scopeText).toContain(PLATFORM_LABELS[WEEK_FIXTURE.scope.excluded_platforms[0]!])
    const summaryText = summary.text()
    for (const forbidden of ["Asia/Shanghai", "00:00", "24:00"]) {
      expect(summaryText).not.toContain(forbidden)
    }
    expect(
      summary
        .get(".card-b")
        .findAll("p")
        .map((node) => node.attributes("data-testid")),
    ).toEqual(["report-window", "report-comparison", "report-scope"])
    expect(summary.findAll("p")).toHaveLength(3)
    expect(wrapper.find('[data-testid="report-generated"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="report-global-note"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="report-status"]').exists()).toBe(false)
    expect(sectionCards(wrapper)).toHaveLength(WEEK_SECTION_COUNT)
    expect(sectionCards(wrapper).map((card) => card.attributes("data-section-key"))).toEqual(
      ALL_SECTION_DEFS.filter((item) => !item.monthOnly).map((item) => item.key),
    )
    expect(wrapper.findAll('[data-testid="report-metrics"]').length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="report-bars"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="report-series-chart"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="data-row"]').length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    // 每段一条 comment：OK 在数据之后，EMPTY 只在空态描述里出现一次
    const comments = wrapper.findAll('[data-testid="report-section-comment"]')
    expect(comments).toHaveLength(WEEK_SECTION_COUNT)
    expect(comments.every((node) => node.text().trim().length > 0)).toBe(true)
    expect(new Set(comments.map((node) => node.text())).size).toBe(WEEK_SECTION_COUNT)
    for (const card of sectionCards(wrapper)) {
      const comment = card.get('[data-testid="report-section-comment"]').text()
      expect(countOccurrences(card.text(), comment)).toBe(1)
    }
    // 正常夹具的 notes:[] / note:null 不渲染成字面量
    expect(wrapper.text()).not.toContain("null")
    expect(wrapper.text()).not.toContain("[]")
    const ranking = sectionCards(wrapper).find(
      (card) => card.attributes("data-section-key") === "ranking_movement",
    )
    expect(ranking).toBeTruthy()
    expect(ranking!.attributes("data-status")).toBe("EMPTY")
    expect(ranking!.findAll('[data-testid="report-section-comment"]')).toHaveLength(1)
    // 打印标题区（屏幕隐藏）：纯日期周期、进行中时间、scope；不含时区/比较/星期
    const printHead = wrapper.get('[data-testid="report-print-head"]')
    expect(printHead.text()).toContain("JUFE Algo")
    const printPeriod = wrapper.get('[data-testid="report-print-period"]').text()
    expect(printPeriod).toContain("2026-12-14")
    expect(printPeriod).toContain("2026-12-20")
    const printMeta = wrapper.get('[data-testid="report-print-meta"]').text()
    expect(printMeta).toContain("2026-12-19 18:05")
    expect(printMeta.split("2026-12-19 18:05")).toHaveLength(3)
    expect(wrapper.get('[data-testid="report-print-scope"]').text()).toBe(scopeText)
    expect(printHead.text()).not.toContain("Asia/Shanghai")
    const metricValues = wrapper
      .findAll('[data-testid="report-metric-value"]')
      .map((node) => node.text())
    expect(metricValues).toContain("4321")
    expect(metricValues).toContain("—")
    expect(metricValues).toContain("0")
    wrapper.unmount()
  })

  it("深链 ?period=MONTH&anchor= 直接请求并显示 31 个 section；切换周报同步 URL 与请求", async () => {
    const calls = serveReports()
    const router = await buildRouter("/content/reports?period=MONTH&anchor=2026-12-16")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-01")
    expect(calls).toEqual([{ period: "MONTH", anchor: "2026-12-16" }])
    expect(wrapper.get('[data-testid="report-tab-month"]').attributes("aria-selected")).toBe("true")
    expect(wrapper.get('[data-testid="report-tab-week"]').attributes("aria-selected")).toBe("false")
    expect(sectionCards(wrapper)).toHaveLength(MONTH_SECTION_COUNT)
    expect(sectionCards(wrapper).map((card) => card.attributes("data-section-key"))).toContain(
      "submit_weekday_distribution",
    )
    expect(wrapper.get('[data-testid="report-range"]').text()).toBe("2026-12-01 — 2026-12-31")
    expect((wrapper.get('[data-testid="report-date"]').element as HTMLInputElement).value).toBe(
      "2026-12-16",
    )
    await wrapper.get('[data-testid="report-tab-week"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    expect(router.currentRoute.value.path).toBe("/content/reports")
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-16" })
    expect(calls[1]).toEqual({ period: "WEEK", anchor: "2026-12-16" })
    await waitForReport(wrapper, "2026-12-14")
    expect(wrapper.get('[data-testid="report-tab-week"]').attributes("aria-selected")).toBe("true")
    expect(sectionCards(wrapper)).toHaveLength(WEEK_SECTION_COUNT)
    expect(wrapper.get('[data-testid="report-window"]').text()).toContain("2026-12-14")
    expect(wrapper.get('[data-testid="report-comparison"]').text()).toContain("2026-12-07")
    const rangeText = wrapper.get('[data-testid="report-range"]').text()
    expect(rangeText).toContain("2026-12-14")
    expect(rangeText).toContain("2026-12-20")
    wrapper.unmount()
  })

  it("非法 period/anchor 回退默认；默认无 anchor 切换月报只带 period", async () => {
    const calls = serveReports()
    const router = await buildRouter("/content/reports?period=YEAR&anchor=2026-02-30")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    expect(calls).toEqual([{ period: "WEEK", anchor: null }])
    expect(wrapper.get('[data-testid="report-tab-week"]').attributes("aria-selected")).toBe("true")
    const rangeText = wrapper.get('[data-testid="report-range"]').text()
    expect(rangeText).toContain("2026-12-14")
    expect(rangeText).toContain("2026-12-20")
    const dateInput = wrapper.get('[data-testid="report-date"]')
    expect((dateInput.element as HTMLInputElement).value).toBe("2026-12-19")
    expect(dateInput.attributes("max")).toBe("2026-12-19")
    await wrapper.get('[data-testid="report-tab-month"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    expect(router.currentRoute.value.query).toEqual({ period: "MONTH" })
    expect(calls[1]).toEqual({ period: "MONTH", anchor: null })
    await waitForReport(wrapper, "2026-12-01")
    expect(sectionCards(wrapper)).toHaveLength(MONTH_SECTION_COUNT)
    wrapper.unmount()
  })

  it("上一期/下一期/回到本期/日期定位更新 URL 并重新请求；当前周期下一期禁用", async () => {
    const calls = serveReports()
    const router = await buildRouter("/content/reports?period=WEEK")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    expect(calls).toEqual([{ period: "WEEK", anchor: null }])
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeDefined()
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(false)

    await wrapper.get('[data-testid="report-prev"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-07" })
    expect(calls[1]).toEqual({ period: "WEEK", anchor: "2026-12-07" })
    await waitForReport(wrapper, "2026-12-07")
    const prevRange = wrapper.get('[data-testid="report-range"]').text()
    expect(prevRange).toContain("2026-12-07")
    expect(prevRange).toContain("2026-12-13")
    expect(wrapper.get('[data-testid="report-body"]').attributes("data-complete")).toBe("true")
    const doneWindow = wrapper.get('[data-testid="report-window"]').text()
    expect(doneWindow).toContain("2026-12-07")
    expect(doneWindow).not.toContain("2026-12-19 18:05")
    const doneComparison = wrapper.get('[data-testid="report-comparison"]').text()
    expect(doneComparison).toContain("2026-11-30")
    expect(doneComparison).toContain("2026-12-06")
    expect(wrapper.find('[data-testid="report-generated"]').exists()).toBe(false)
    const endedMeta = wrapper.get('[data-testid="report-print-meta"]').text()
    expect(endedMeta).toContain("2026-12-19 18:05")
    expect(endedMeta.split("2026-12-19 18:05")).toHaveLength(2)
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeUndefined()
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(true)

    await wrapper.get('[data-testid="report-next"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(3))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    expect(calls[2]).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    await waitForReport(wrapper, "2026-12-14")
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeDefined()

    await wrapper.get('[data-testid="report-prev"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(4))
    await waitForReport(wrapper, "2026-12-07")
    await wrapper.get('[data-testid="report-current"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(5))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    expect(calls[4]).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    await waitForReport(wrapper, "2026-12-14")

    const input = wrapper.get('[data-testid="report-date"]')
    ;(input.element as HTMLInputElement).value = "2026-12-10"
    await input.trigger("change")
    await vi.waitFor(() => expect(calls.length).toBe(6))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-10" })
    expect(calls[5]).toEqual({ period: "WEEK", anchor: "2026-12-10" })
    await waitForReport(wrapper, "2026-12-07")
    const locatedRange = wrapper.get('[data-testid="report-range"]').text()
    expect(locatedRange).toContain("2026-12-07")
    expect(locatedRange).toContain("2026-12-13")
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeUndefined()
    wrapper.unmount()
  })

  it("刷新保留旧报告并标 aria-busy/正在更新，完成后替换且 URL 不变", async () => {
    let count = 0
    const refreshedComment = "刷新后的新点评。"
    server.use(
      http.get("/api/admin/period-reports", async () => {
        count += 1
        const report: PeriodReport = buildPeriodReport("WEEK", undefined)
        if (count === 1) return json(report)
        report.sections[0] = {
          ...report.sections[0]!,
          comment: refreshedComment,
          metrics: [
            {
              key: "submits",
              label: "提交次数",
              value: 5000,
              unit: "COUNT",
              previous: 4000,
              delta_absolute: 1000,
              delta_percent: 25.0,
            },
          ],
        }
        await delay(80)
        return json(report)
      }),
    )
    const router = await buildRouter("/content/reports?period=WEEK")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    expect(wrapper.findAll('[data-testid="report-metric-value"]')[0]!.text()).toBe("4321")
    const pathBefore = router.currentRoute.value.fullPath
    await wrapper.get('[data-testid="report-refresh"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="report-updating"]').exists()).toBe(true),
    )
    expect(wrapper.get('[data-testid="report-body"]').attributes("aria-busy")).toBe("true")
    expect(wrapper.get('[data-testid="report-refresh"]').attributes("disabled")).toBeDefined()
    expect(wrapper.get('[data-testid="report-export"]').attributes("disabled")).toBeDefined()
    expect(sectionCards(wrapper)).toHaveLength(WEEK_SECTION_COUNT)
    expect(wrapper.findAll('[data-testid="report-metric-value"]')[0]!.text()).toBe("4321")
    expect(router.currentRoute.value.fullPath).toBe(pathBefore)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="report-metric-value"]')[0]!.text()).toBe("5000"),
    )
    expect(wrapper.find('[data-testid="report-updating"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="report-body"]').attributes("aria-busy")).toBeUndefined()
    expect(wrapper.get('[data-testid="report-section-comment"]').text()).toBe(refreshedComment)
    expect(wrapper.get('[data-testid="report-export"]').attributes("disabled")).toBeUndefined()
    expect(router.currentRoute.value.fullPath).toBe(pathBefore)
    wrapper.unmount()
  })

  it("已有报告后刷新失败：ErrorState 替换旧数据，重试恢复", async () => {
    let count = 0
    const retriedComment = "重试成功的点评。"
    server.use(
      http.get("/api/admin/period-reports", () => {
        count += 1
        if (count === 2) return problemResponse(500, "INTERNAL", "ERR_REPORT_AGGREGATION")
        const report: PeriodReport = buildPeriodReport("WEEK", undefined)
        if (count >= 3) report.sections[0]!.comment = retriedComment
        return json(report)
      }),
    )
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    await wrapper.get('[data-testid="report-refresh"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain("ERR_REPORT_AGGREGATION")
    expect(wrapper.find('[data-testid="report-summary"]').exists()).toBe(false)
    expect(sectionCards(wrapper)).toHaveLength(0)
    expect(wrapper.find('[data-testid="report-export"]').exists()).toBe(false)
    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await waitForReport(wrapper, "2026-12-14")
    expect(count).toBe(3)
    expect(wrapper.get('[data-testid="report-section-comment"]').text()).toBe(retriedComment)
    wrapper.unmount()
  })

  it("请求竞态：后发请求先返回后，晚到的旧响应不覆盖新周期", async () => {
    const calls: string[] = []
    server.use(
      http.get("/api/admin/period-reports", async ({ request }) => {
        const url = new URL(request.url)
        const period = url.searchParams.get("period")
        const anchor = url.searchParams.get("anchor")
        calls.push(String(period) + ":" + String(anchor))
        if (anchor === null) {
          await delay(120)
          return json(buildPeriodReport("WEEK", undefined))
        }
        return json(buildPeriodReport("WEEK", anchor))
      }),
    )
    const router = await buildRouter("/content/reports?period=WEEK")
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(calls.length).toBe(1))
    await wrapper.get('[data-testid="report-prev"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    await waitForReport(wrapper, "2026-12-07")
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(wrapper.get('[data-testid="report-summary"]').text()).toContain("2026-12-07")
    expect(wrapper.text()).not.toContain("2026-12-14")
    expect(wrapper.find('[data-testid="report-updating"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="report-body"]').attributes("aria-busy")).toBeUndefined()
    expect(wrapper.get('[data-testid="report-refresh"]').attributes("disabled")).toBeUndefined()
    wrapper.unmount()
  })

  it("403 → NoPermission 不渲染任何数据", async () => {
    serveReports({ make: () => problemResponse(403, "PERMISSION_DENIED", "仅管理员可查看") })
    const router = await buildRouter("/content/reports?period=WEEK")
    const wrapper = mountPage(router)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.get('[data-testid="no-permission"]').text().trim().length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="report-summary"]').exists()).toBe(false)
    expect(sectionCards(wrapper)).toHaveLength(0)
    expect(wrapper.find('[data-testid="report-controls"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="report-export"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("400 → ErrorState 显示后端原因且不渲染旧/伪数据", async () => {
    serveReports({ make: () => problemResponse(400, "INVALID_ARGUMENT", "ERR_FUTURE_PERIOD") })
    const router = await buildRouter("/content/reports?period=WEEK&anchor=2026-12-28")
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.get('[data-testid="error-state"]').text()).toContain("ERR_FUTURE_PERIOD")
    expect(wrapper.find('[data-testid="report-summary"]').exists()).toBe(false)
    expect(sectionCards(wrapper)).toHaveLength(0)
    expect(wrapper.find('[data-testid="report-export"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it("周报拆分行政班/选课班两节三列；导出作业、操作日志分布、上游数据源新鲜度三节不再出现", async () => {
    serveReports()
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    const cards = sectionCards(wrapper)
    const keys = cards.map((card) => card.attributes("data-section-key"))
    expect(keys).toContain("admin_classes")
    expect(keys).toContain("elective_classes")
    expect(keys.indexOf("elective_classes")).toBe(keys.indexOf("admin_classes") + 1)
    // 报告只展示学生训练相关段落：同步作业收尾，已删除的运维三节不出现
    expect(keys.at(-1)).toBe("sync_activity")
    for (const removed of ["export_activity", "ops_actions", "source_health"]) {
      expect(keys).not.toContain(removed)
    }
    const admin = cards.find((card) => card.attributes("data-section-key") === "admin_classes")!
    const elective = cards.find(
      (card) => card.attributes("data-section-key") === "elective_classes",
    )!
    const adminHeaderNodes = admin.findAll('[data-testid="data-header"]')
    const electiveHeaderNodes = elective.findAll('[data-testid="data-header"]')
    expect(adminHeaderNodes).toHaveLength(3)
    expect(adminHeaderNodes.map((node) => node.attributes("data-column-key"))).toEqual([
      "name",
      "active_rate",
      "solved_pairs",
    ])
    expect(electiveHeaderNodes.map((node) => node.attributes("data-column-key"))).toEqual(
      adminHeaderNodes.map((node) => node.attributes("data-column-key")),
    )
    expect(adminHeaderNodes.map((node) => node.text())).toEqual(
      electiveHeaderNodes.map((node) => node.text()),
    )
    expect(adminHeaderNodes.every((node) => node.text().trim().length > 0)).toBe(true)
    expect(admin.findAll('[data-testid="data-row"]')).toHaveLength(2)
    expect(elective.findAll('[data-testid="data-row"]')).toHaveLength(3)
    const adminNames = fixtureRows("admin_classes").map((row) => String(row.cells[0]))
    const electiveNames = fixtureRows("elective_classes").map((row) => String(row.cells[0]))
    for (const name of adminNames) {
      expect(admin.text()).toContain(name)
      expect(elective.text()).not.toContain(name)
    }
    for (const name of electiveNames) {
      expect(elective.text()).toContain(name)
      expect(admin.text()).not.toContain(name)
    }
    wrapper.unmount()
  })

  it("周报榜单夹具：成员一览只渲染服务端给出的前 10 行；零活跃成员列学号/行政班/最近一次提交，空学号显示「—」", async () => {
    serveReports()
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    const cards = sectionCards(wrapper)

    const members = cards.find((card) => card.attributes("data-section-key") === "members")
    expect(members, "未找到成员一览卡").toBeTruthy()
    const memberRows = members!.findAll('[data-testid="data-row"]')
    const memberFixtureRows = fixtureRows("members")
    const firstMemberName = String(memberFixtureRows[0]!.cells[1])
    expect(memberRows).toHaveLength(10)
    expect(memberRows[0]!.text()).toContain(String(memberFixtureRows[0]!.cells[1]))
    expect(memberRows[9]!.text()).toContain(String(memberFixtureRows[9]!.cells[1]))
    expect(members!.text()).not.toContain(firstMemberName.replace("01", "11"))
    // 不超过 20 行不出现展开/收起入口（不再宣称周报全量列名单）
    expect(members!.find('[data-testid="report-table-toggle"]').exists()).toBe(false)

    const inactive = cards.find(
      (card) => card.attributes("data-section-key") === "inactive_members",
    )
    expect(inactive, "未找到零活跃成员卡").toBeTruthy()
    const inactiveHeaders = inactive!.findAll('[data-testid="data-header"]')
    expect(inactiveHeaders).toHaveLength(3)
    expect(inactiveHeaders.map((node) => node.attributes("data-column-key"))).toEqual([
      "student_id",
      "admin_class",
      "last_submit",
    ])
    expect(inactiveHeaders.every((node) => node.text().trim().length > 0)).toBe(true)
    const inactiveRows = inactive!.findAll('[data-testid="data-row"]')
    const inactiveFixtureRows = fixtureRows("inactive_members")
    expect(inactiveRows).toHaveLength(2)
    expect(inactiveRows[0]!.text()).toContain(String(inactiveFixtureRows[0]!.cells[0]))
    expect(inactiveRows[0]!.text()).toContain(String(inactiveFixtureRows[0]!.cells[2]))
    expect(inactiveRows[1]!.text()).toContain("—")
    expect(inactiveRows[1]!.text()).toContain(String(inactiveFixtureRows[1]!.cells[1]))
    expect(inactiveRows.some((row) => row.text().includes(firstMemberName))).toBe(false)
    wrapper.unmount()
  })

  it("通用长表：超过 20 行时全量行常驻 DOM，屏幕默认折叠第 21 行起，可展开并收起", async () => {
    const longRows = Array.from({ length: 25 }, (_, index) => ({
      cells: [
        String(index + 1),
        "长表项目 " + String(index + 1).padStart(2, "0"),
        index === 1 ? null : "+" + String(index),
      ],
    }))
    serveReports({
      make: (call) => {
        const report = buildPeriodReport(
          call.period === "MONTH" ? "MONTH" : "WEEK",
          call.anchor ?? undefined,
        )
        report.sections.push({
          key: "future_long_table",
          title: "自定义长表",
          kind: "TABLE",
          status: "OK",
          note: null,
          comment: "通用长表点评。",
          columns: [
            { key: "rank", label: "序号", align: "RIGHT" },
            { key: "name", label: "项目", align: "LEFT" },
            { key: "change", label: "变化", align: "RIGHT" },
          ],
          rows: longRows,
        })
        return json(report)
      },
    })
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    const longTable = sectionCards(wrapper).find(
      (card) => card.attributes("data-section-key") === "future_long_table",
    )
    expect(longTable, "未找到长表卡").toBeTruthy()
    // 折叠状态类标记第 21 行起屏幕隐藏，属可见性状态断言
    const hiddenRows = () =>
      longTable!
        .findAll('[data-testid="data-row"]')
        .filter((row) => row.classes("report-row--after-preview"))
    expect(longTable!.findAll('[data-testid="data-row"]')).toHaveLength(25)
    expect(hiddenRows()).toHaveLength(5)
    expect(longTable!.text()).toContain(String(longRows[0]!.cells[1]))
    expect(longTable!.text()).toContain(String(longRows[24]!.cells[1]))
    const toggle = longTable!.get('[data-testid="report-table-toggle"]')
    expect(toggle.attributes("aria-expanded")).toBe("false")
    expect(toggle.text().trim().length).toBeGreaterThan(0)
    await toggle.trigger("click")
    const rows = longTable!.findAll('[data-testid="data-row"]')
    expect(rows).toHaveLength(25)
    expect(hiddenRows()).toHaveLength(0)
    expect(rows[0]!.text()).toContain(String(longRows[0]!.cells[1]))
    expect(rows[24]!.text()).toContain(String(longRows[24]!.cells[1]))
    expect(longTable!.get('[data-testid="report-table-toggle"]').attributes("aria-expanded")).toBe(
      "true",
    )
    await longTable!.get('[data-testid="report-table-toggle"]').trigger("click")
    expect(longTable!.findAll('[data-testid="data-row"]')).toHaveLength(25)
    expect(hiddenRows()).toHaveLength(5)
    wrapper.unmount()
  })

  it("服务端新增任意 key 的现有 kind section 时，无需改前端即按序展示", async () => {
    serveReports({
      make: (call) => {
        const report: PeriodReport = buildPeriodReport(
          call.period === "MONTH" ? "MONTH" : "WEEK",
          call.anchor ?? undefined,
        )
        report.sections.push({
          key: "future_engagement",
          title: "未来新增互动指标",
          kind: "METRICS",
          status: "OK",
          note: null,
          comment: "由后端注册表驱动。",
          metrics: [
            {
              key: "likes",
              label: "新增互动",
              value: 99.9,
              unit: "DECIMAL",
              previous: 80.0,
              delta_absolute: 19.9,
              delta_percent: 24.9,
            },
          ],
        })
        return json(report)
      },
    })
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    const cards = sectionCards(wrapper)
    expect(cards).toHaveLength(WEEK_SECTION_COUNT + 1)
    expect(cards.at(-1)!.attributes("data-section-key")).toBe("future_engagement")
    const change = cards.at(-1)!.get('[data-testid="report-metric-change"]').text()
    expect(change).toContain("80.0")
    expect(change).toContain("19.9")
    expect(change).toContain("24.9")
    wrapper.unmount()
  })

  it("全空报告（MONTH 31 / WEEK 30）：全部段正常显示，每段恰一条空态 comment，导出可用", async () => {
    for (const [period, count] of [
      ["MONTH", MONTH_SECTION_COUNT],
      ["WEEK", WEEK_SECTION_COUNT],
    ] as const) {
      serveReports({
        make: (call) => json(buildAllEmptyPeriodReport(period, call.anchor ?? undefined)),
      })
      const router = await buildRouter(`/content/reports?period=${period}`)
      const wrapper = mountPage(router)
      await waitForReport(wrapper, period === "MONTH" ? "2026-12-01" : "2026-12-14")
      expect(sectionCards(wrapper)).toHaveLength(count)
      expect(wrapper.findAll('[data-testid="empty-state"]')).toHaveLength(count)
      const comments = wrapper.findAll('[data-testid="report-section-comment"]')
      expect(comments).toHaveLength(count)
      expect(new Set(comments.map((node) => node.text())).size).toBe(count)
      const scopeText = wrapper.get('[data-testid="report-scope"]').text()
      expect(scopeText).toContain("0")
      expect(scopeText.trim().length).toBeGreaterThan(0)
      expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(false)
      expect(wrapper.get('[data-testid="report-export"]').attributes("disabled")).toBeUndefined()
      const printScope = wrapper.get('[data-testid="report-print-scope"]').text()
      expect(printScope).toBe(scopeText)
      const printMeta = wrapper.get('[data-testid="report-print-meta"]').text()
      expect(printMeta.split("2026-12-19 18:05")).toHaveLength(3)
      wrapper.unmount()
    }
  })

  it("ADMIN / ASSISTANT / TEACHER 访问报告时按同一响应正常渲染（页面不按角色写分支）", async () => {
    for (const role of ["ADMIN", "ASSISTANT", "TEACHER"] as const) {
      serveReports()
      const router = await buildRouter("/content/reports?period=WEEK")
      const wrapper = mountPage(router)
      await waitForReport(wrapper, "2026-12-14")
      expect(sectionCards(wrapper), role).toHaveLength(WEEK_SECTION_COUNT)
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="report-export"]').exists()).toBe(true)
      wrapper.unmount()
    }
  })

  it("导出 PDF：点击临时换文件名并调用 window.print，afterprint 恢复；Ctrl+P 同样换名并恢复", async () => {
    serveReports()
    const router = await buildRouter("/content/reports?period=WEEK")
    document.title = DEFAULT_DOCUMENT_TITLE
    const printSpy = vi.fn()
    const originalPrint = window.print
    Object.defineProperty(window, "print", { configurable: true, writable: true, value: printSpy })
    try {
      const wrapper = mountPage(router)
      await waitForReport(wrapper, "2026-12-14")
      const button = wrapper.get('[data-testid="report-export"]')
      expect(button.attributes("disabled")).toBeUndefined()
      const hint = wrapper.get('[data-testid="report-export-hint"]')
      expect(hint.text().trim().length).toBeGreaterThan(0)
      expect(button.attributes("aria-describedby")).toBe(hint.attributes("id"))
      await button.trigger("click")
      await vi.waitFor(() => expect(printSpy).toHaveBeenCalledTimes(1))
      expect(document.title).toContain("2026-12-14")
      expect(document.title).toContain("2026-12-20")
      expect(document.title).not.toBe(DEFAULT_DOCUMENT_TITLE)
      window.dispatchEvent(new Event("afterprint"))
      expect(document.title).toBe(DEFAULT_DOCUMENT_TITLE)
      // Ctrl+P：未点按钮也临时换名，afterprint 恢复
      window.dispatchEvent(new Event("beforeprint"))
      expect(document.title).toContain("2026-12-14")
      expect(document.title).not.toBe(DEFAULT_DOCUMENT_TITLE)
      window.dispatchEvent(new Event("afterprint"))
      expect(document.title).toBe(DEFAULT_DOCUMENT_TITLE)
      expect(printSpy).toHaveBeenCalledTimes(1)
      wrapper.unmount()
      // 卸载后移除监听：不再改标题
      window.dispatchEvent(new Event("beforeprint"))
      expect(document.title).toBe(DEFAULT_DOCUMENT_TITLE)
    } finally {
      Object.defineProperty(window, "print", {
        configurable: true,
        writable: true,
        value: originalPrint,
      })
    }
  })

  it("月报导出：默认文件名到月份；打印标题区是纯日期周期 + 生成于，不含星期", async () => {
    serveReports()
    const router = await buildRouter("/content/reports?period=MONTH&anchor=2026-12-16")
    document.title = DEFAULT_DOCUMENT_TITLE
    const printSpy = vi.fn()
    const originalPrint = window.print
    Object.defineProperty(window, "print", { configurable: true, writable: true, value: printSpy })
    try {
      const wrapper = mountPage(router)
      await waitForReport(wrapper, "2026-12-01")
      expect(wrapper.get('[data-testid="report-body"]').attributes("data-period")).toBe("MONTH")
      expect(
        wrapper.get('[data-testid="report-print-title"]').text().trim().length,
      ).toBeGreaterThan(0)
      expect(wrapper.get('[data-testid="report-print-period"]').text()).toBe(
        "2026-12-01 — 2026-12-31",
      )
      expect(wrapper.get('[data-testid="report-print-meta"]').text()).toContain("2026-12-19 18:05")
      await wrapper.get('[data-testid="report-export"]').trigger("click")
      await vi.waitFor(() => expect(printSpy).toHaveBeenCalledTimes(1))
      expect(document.title).toContain("2026-12")
      expect(document.title).not.toBe(DEFAULT_DOCUMENT_TITLE)
      window.dispatchEvent(new Event("afterprint"))
      expect(document.title).toBe(DEFAULT_DOCUMENT_TITLE)
      wrapper.unmount()
    } finally {
      Object.defineProperty(window, "print", {
        configurable: true,
        writable: true,
        value: originalPrint,
      })
    }
  })

  it("恢复后的兼容契约：夹具顶层 notes=[]、每段 note=null 且 comment 非空唯一（31/30 段）", () => {
    expect(WEEK_SECTION_COUNT).toBe(30)
    expect(MONTH_SECTION_COUNT).toBe(31)
    const reports: PeriodReport[] = [
      buildPeriodReport("WEEK"),
      buildPeriodReport("MONTH"),
      buildAllEmptyPeriodReport("WEEK"),
      buildAllEmptyPeriodReport("MONTH"),
    ]
    for (const report of reports) {
      expect(report.notes).toEqual([])
      expect(report.sections).toHaveLength(
        report.period === "WEEK" ? WEEK_SECTION_COUNT : MONTH_SECTION_COUNT,
      )
      expect(report.sections.every((section) => section.note === null)).toBe(true)
      expect(report.sections.every((section) => section.comment.trim().length > 0)).toBe(true)
      expect(new Set(report.sections.map((section) => section.comment)).size).toBe(
        report.sections.length,
      )
      for (const removed of ["export_activity", "ops_actions", "source_health"]) {
        expect(report.sections.map((section) => section.key)).not.toContain(removed)
      }
      expect(report.sections.at(-1)?.key).toBe("sync_activity")
    }
  })

  it("旧字段哨兵：后端回传非空 notes/note 时页面与打印标题区 DOM 不渲染，comment 仍每段一次", async () => {
    const legacyGlobalNote = "旧全局哨兵"
    const legacySectionNote = "旧口径哨兵"
    let expectedComments: string[] = []
    serveReports({
      make: (call) => {
        const report: PeriodReport = buildPeriodReport(
          call.period === "MONTH" ? "MONTH" : "WEEK",
          call.anchor ?? undefined,
        )
        report.notes = [legacyGlobalNote]
        report.sections[0] = { ...report.sections[0]!, note: legacySectionNote }
        const emptySection = report.sections.find((section) => section.status === "EMPTY")
        expect(emptySection, "夹具应含一个 EMPTY 段用于哨兵").toBeTruthy()
        if (emptySection) emptySection.note = legacySectionNote
        expectedComments = report.sections.map((section) => section.comment)
        return json(report)
      },
    })
    const router = await buildRouter("/content/reports?period=WEEK")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "2026-12-14")
    expect(expectedComments).toHaveLength(WEEK_SECTION_COUNT)
    const bodyText = wrapper.get('[data-testid="report-body"]').text()
    const allText = wrapper.text()
    const printHeadText = wrapper.get('[data-testid="report-print-head"]').text()
    for (const text of [bodyText, allText, printHeadText]) {
      expect(text).not.toContain(legacyGlobalNote)
      expect(text).not.toContain(legacySectionNote)
      expect(text).not.toContain("null")
      expect(text).not.toContain("[]")
    }
    const comments = wrapper
      .findAll('[data-testid="report-section-comment"]')
      .map((node) => node.text())
    expect(comments).toEqual(expectedComments)
    expect(new Set(comments).size).toBe(WEEK_SECTION_COUNT)
    // 页面/打印根均不出现第二套旧说明文本
    expect(wrapper.findAll('[data-testid="report-section-comment"]')).toHaveLength(
      WEEK_SECTION_COUNT,
    )
    wrapper.unmount()
  })
})
