/**
 * 管理员周报/月报页：URL state、自动/切换/翻页/刷新请求、全量 section 渲染、错误与权限、长表展开。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { mount } from "@vue/test-utils"
import { createMemoryHistory, createRouter, type Router } from "vue-router"
import { delay, http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import AdminReportsPage from "@/pages/admin/reports/AdminReportsPage.vue"
import {
  ALL_SECTION_DEFS,
  WEEK_SECTION_COUNT,
  buildPeriodReport,
} from "@/test/msw/periodReportFixture"
import type { PeriodReport } from "@/features/admin-ops"

const TODAY_ISO = "2026-12-19T10:00:00Z"

const buildRouter = async (path = "/dashboard/reports"): Promise<Router> => {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: "/dashboard", name: "AdminHome", component: { template: "<div />" } },
      { path: "/dashboard/reports", name: "AdminReports", component: { template: "<div />" } },
    ],
  })
  await router.push(path)
  await router.isReady()
  return router
}

const mountPage = (router: Router) =>
  mount(AdminReportsPage, {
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
      return HttpResponse.json(buildPeriodReport(kind, call.anchor ?? undefined))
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

describe("管理员周报/月报页", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] })
    vi.setSystemTime(new Date(TODAY_ISO))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("默认进入自动请求 WEEK（无 anchor）并展示报告头、口径与全部 32 个 section", async () => {
    const calls = serveReports()
    const router = await buildRouter()
    const wrapper = mountPage(router)
    expect(wrapper.find('[data-testid="loading-state"]').exists()).toBe(true)
    await waitForReport(wrapper, "周报 · 2026-12-14")
    expect(calls).toEqual([{ period: "WEEK", anchor: null }])
    expect(wrapper.get('[data-testid="crumb-current"]').text()).toBe("周报与月报")
    expect(wrapper.find('a[href="/dashboard"]').exists()).toBe(true)
    const summary = wrapper.get('[data-testid="report-summary"]')
    expect(summary.text()).toContain(
      "周期 2026-12-14 00:00 — 2026-12-20 24:00（Asia/Shanghai） · 数据截至 2026-12-19 18:05",
    )
    expect(summary.text()).toContain("本期未结束")
    expect(summary.text()).toContain("比较：上期同期")
    expect(summary.text()).toContain("可统计成员 512 人")
    expect(summary.text()).toContain("活跃成员 310 人")
    expect(summary.text()).toContain("不含平台：力扣")
    expect(summary.text()).toContain("时间窗统计不含力扣")
    expect(sectionCards(wrapper)).toHaveLength(WEEK_SECTION_COUNT)
    const text = wrapper.text()
    let after = -1
    for (const def of ALL_SECTION_DEFS.filter((item) => !item.monthOnly)) {
      const position = text.indexOf(def.title, after + 1)
      expect(position, "section 缺失或顺序不一致：" + def.title).toBeGreaterThan(after)
      after = position
    }
    expect(wrapper.findAll('[data-testid="report-metrics"]').length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="report-bars"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="report-series-chart"]').exists()).toBe(true)
    expect(wrapper.findAll('[data-testid="data-row"]').length).toBeGreaterThan(0)
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("本期名次较上期没有上升或新上榜成员")
    const metricValues = wrapper
      .findAll('[data-testid="report-metric-value"]')
      .map((node) => node.text())
    expect(metricValues).toContain("4321")
    expect(metricValues).toContain("—")
    expect(metricValues).toContain("0")
    wrapper.unmount()
  })

  it("深链 ?period=MONTH&anchor= 直接请求并显示 33 个 section；切换周报同步 URL 与请求", async () => {
    const calls = serveReports()
    const router = await buildRouter("/dashboard/reports?period=MONTH&anchor=2026-12-16")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "月报 · 2026-12-01")
    expect(calls).toEqual([{ period: "MONTH", anchor: "2026-12-16" }])
    expect(wrapper.get('[data-testid="report-tab-month"]').attributes("aria-selected")).toBe("true")
    expect(wrapper.get('[data-testid="report-tab-week"]').attributes("aria-selected")).toBe("false")
    expect(sectionCards(wrapper)).toHaveLength(33)
    expect(wrapper.text()).toContain("提交星期分布")
    expect(wrapper.get('[data-testid="report-range"]').text()).toBe("2026-12-01 — 2026-12-31")
    expect((wrapper.get('[data-testid="report-date"]').element as HTMLInputElement).value).toBe(
      "2026-12-16",
    )
    await wrapper.get('[data-testid="report-tab-week"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    expect(router.currentRoute.value.path).toBe("/dashboard/reports")
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-16" })
    expect(calls[1]).toEqual({ period: "WEEK", anchor: "2026-12-16" })
    await waitForReport(wrapper, "周报 · 2026-12-14")
    expect(wrapper.get('[data-testid="report-tab-week"]').attributes("aria-selected")).toBe("true")
    expect(sectionCards(wrapper)).toHaveLength(WEEK_SECTION_COUNT)
    expect(wrapper.get('[data-testid="report-range"]').text()).toBe(
      "2026-12-14 周一 — 2026-12-20 周日",
    )
    wrapper.unmount()
  })

  it("非法 period/anchor 回退默认；默认无 anchor 切换月报只带 period", async () => {
    const calls = serveReports()
    const router = await buildRouter("/dashboard/reports?period=YEAR&anchor=2026-02-30")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "周报 · 2026-12-14")
    expect(calls).toEqual([{ period: "WEEK", anchor: null }])
    expect(wrapper.get('[data-testid="report-tab-week"]').attributes("aria-selected")).toBe("true")
    expect(wrapper.get('[data-testid="report-range"]').text()).toBe(
      "2026-12-14 周一 — 2026-12-20 周日",
    )
    const dateInput = wrapper.get('[data-testid="report-date"]')
    expect((dateInput.element as HTMLInputElement).value).toBe("2026-12-19")
    expect(dateInput.attributes("max")).toBe("2026-12-19")
    await wrapper.get('[data-testid="report-tab-month"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    expect(router.currentRoute.value.query).toEqual({ period: "MONTH" })
    expect(calls[1]).toEqual({ period: "MONTH", anchor: null })
    await waitForReport(wrapper, "月报 · 2026-12-01")
    expect(sectionCards(wrapper)).toHaveLength(33)
    wrapper.unmount()
  })

  it("上一期/下一期/回到本期/日期定位更新 URL 并重新请求；当前周期下一期禁用", async () => {
    const calls = serveReports()
    const router = await buildRouter("/dashboard/reports?period=WEEK")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "周报 · 2026-12-14")
    expect(calls).toEqual([{ period: "WEEK", anchor: null }])
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeDefined()
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(false)

    await wrapper.get('[data-testid="report-prev"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-07" })
    expect(calls[1]).toEqual({ period: "WEEK", anchor: "2026-12-07" })
    await waitForReport(wrapper, "周报 · 2026-12-07")
    expect(wrapper.get('[data-testid="report-range"]').text()).toBe(
      "2026-12-07 周一 — 2026-12-13 周日",
    )
    expect(wrapper.get('[data-testid="report-summary"]').text()).toContain("本期已结束")
    expect(wrapper.get('[data-testid="report-summary"]').text()).toContain("比较：上一完整周期")
    expect(wrapper.get('[data-testid="report-generated"]').text()).toContain(
      "报告生成时间：2026-12-19 18:05",
    )
    expect(wrapper.get('[data-testid="report-window"]').text()).toContain(
      "数据截至 2026-12-14 00:00",
    )
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeUndefined()
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(true)

    await wrapper.get('[data-testid="report-next"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(3))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    expect(calls[2]).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    await waitForReport(wrapper, "周报 · 2026-12-14")
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeDefined()

    await wrapper.get('[data-testid="report-prev"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(4))
    await waitForReport(wrapper, "周报 · 2026-12-07")
    await wrapper.get('[data-testid="report-current"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(5))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    expect(calls[4]).toEqual({ period: "WEEK", anchor: "2026-12-14" })
    await waitForReport(wrapper, "周报 · 2026-12-14")

    const input = wrapper.get('[data-testid="report-date"]')
    ;(input.element as HTMLInputElement).value = "2026-12-10"
    await input.trigger("change")
    await vi.waitFor(() => expect(calls.length).toBe(6))
    expect(router.currentRoute.value.query).toEqual({ period: "WEEK", anchor: "2026-12-10" })
    expect(calls[5]).toEqual({ period: "WEEK", anchor: "2026-12-10" })
    await waitForReport(wrapper, "周报 · 2026-12-07")
    expect(wrapper.get('[data-testid="report-range"]').text()).toBe(
      "2026-12-07 周一 — 2026-12-13 周日",
    )
    expect(wrapper.find('[data-testid="report-current"]').exists()).toBe(true)
    expect(wrapper.get('[data-testid="report-next"]').attributes("disabled")).toBeUndefined()
    wrapper.unmount()
  })

  it("刷新保留旧报告并标 aria-busy/正在更新，完成后替换且 URL 不变", async () => {
    let count = 0
    server.use(
      http.get("/api/admin/period-reports", async () => {
        count += 1
        const report: PeriodReport = buildPeriodReport("WEEK", undefined)
        if (count === 1) return HttpResponse.json(report)
        report.sections[0] = {
          ...report.sections[0]!,
          note: "刷新后的新口径",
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
        return HttpResponse.json(report)
      }),
    )
    const router = await buildRouter("/dashboard/reports?period=WEEK")
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "周报 · 2026-12-14")
    expect(wrapper.findAll('[data-testid="report-metric-value"]')[0]!.text()).toBe("4321")
    const pathBefore = router.currentRoute.value.fullPath
    await wrapper.get('[data-testid="report-refresh"]').trigger("click")
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="report-updating"]').exists()).toBe(true),
    )
    expect(wrapper.get('[data-testid="report-body"]').attributes("aria-busy")).toBe("true")
    expect(wrapper.get('[data-testid="report-refresh"]').attributes("disabled")).toBeDefined()
    expect(sectionCards(wrapper)).toHaveLength(WEEK_SECTION_COUNT)
    expect(wrapper.findAll('[data-testid="report-metric-value"]')[0]!.text()).toBe("4321")
    expect(router.currentRoute.value.fullPath).toBe(pathBefore)
    await vi.waitFor(() =>
      expect(wrapper.findAll('[data-testid="report-metric-value"]')[0]!.text()).toBe("5000"),
    )
    expect(wrapper.find('[data-testid="report-updating"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="report-body"]').attributes("aria-busy")).toBeUndefined()
    expect(wrapper.text()).toContain("刷新后的新口径")
    expect(router.currentRoute.value.fullPath).toBe(pathBefore)
    wrapper.unmount()
  })

  it("已有报告后刷新失败：ErrorState 替换旧数据，重试恢复", async () => {
    let count = 0
    server.use(
      http.get("/api/admin/period-reports", () => {
        count += 1
        if (count === 2) return problemResponse(500, "INTERNAL", "汇总服务暂时不可用")
        const report: PeriodReport = buildPeriodReport("WEEK", undefined)
        if (count >= 3) report.sections[0]!.note = "重试成功"
        return HttpResponse.json(report)
      }),
    )
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "周报 · 2026-12-14")
    await wrapper.get('[data-testid="report-refresh"]').trigger("click")
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.text()).toContain("汇总服务暂时不可用")
    expect(wrapper.find('[data-testid="report-summary"]').exists()).toBe(false)
    expect(sectionCards(wrapper)).toHaveLength(0)
    await wrapper.get('[data-testid="error-retry"]').trigger("click")
    await waitForReport(wrapper, "周报 · 2026-12-14")
    expect(count).toBe(3)
    expect(wrapper.text()).toContain("重试成功")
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
          return HttpResponse.json(buildPeriodReport("WEEK", undefined))
        }
        return HttpResponse.json(buildPeriodReport("WEEK", anchor))
      }),
    )
    const router = await buildRouter("/dashboard/reports?period=WEEK")
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(calls.length).toBe(1))
    await wrapper.get('[data-testid="report-prev"]').trigger("click")
    await vi.waitFor(() => expect(calls.length).toBe(2))
    await waitForReport(wrapper, "周报 · 2026-12-07")
    await new Promise((resolve) => setTimeout(resolve, 150))
    expect(wrapper.get('[data-testid="report-summary"]').text()).toContain("周报 · 2026-12-07")
    expect(wrapper.text()).not.toContain("周报 · 2026-12-14")
    expect(wrapper.find('[data-testid="report-updating"]').exists()).toBe(false)
    expect(wrapper.get('[data-testid="report-body"]').attributes("aria-busy")).toBeUndefined()
    expect(wrapper.get('[data-testid="report-refresh"]').attributes("disabled")).toBeUndefined()
    wrapper.unmount()
  })

  it("403 → NoPermission 不渲染任何数据", async () => {
    serveReports({ make: () => problemResponse(403, "PERMISSION_DENIED", "仅管理员可查看") })
    const router = await buildRouter("/dashboard/reports?period=WEEK")
    const wrapper = mountPage(router)
    await vi.waitFor(() =>
      expect(wrapper.find('[data-testid="no-permission"]').exists()).toBe(true),
    )
    expect(wrapper.text()).toContain("只有管理员可以查看周报与月报")
    expect(wrapper.find('[data-testid="report-summary"]').exists()).toBe(false)
    expect(sectionCards(wrapper)).toHaveLength(0)
    expect(wrapper.find('[data-testid="report-controls"]').exists()).toBe(true)
    wrapper.unmount()
  })

  it("400 → ErrorState 显示后端原因且不渲染旧/伪数据", async () => {
    serveReports({ make: () => problemResponse(400, "INVALID_ARGUMENT", "不能生成未来周期") })
    const router = await buildRouter("/dashboard/reports?period=WEEK&anchor=2026-12-28")
    const wrapper = mountPage(router)
    await vi.waitFor(() => expect(wrapper.find('[data-testid="error-state"]').exists()).toBe(true))
    expect(wrapper.text()).toContain("报告生成失败")
    expect(wrapper.text()).toContain("不能生成未来周期")
    expect(wrapper.find('[data-testid="report-summary"]').exists()).toBe(false)
    expect(sectionCards(wrapper)).toHaveLength(0)
    wrapper.unmount()
  })

  it("成员一览长表默认 20 行，可展开全量并收起，顺序不变", async () => {
    serveReports()
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "周报 · 2026-12-14")
    const members = sectionCards(wrapper).find((card) => card.text().includes("成员一览"))
    expect(members, "未找到成员一览卡").toBeTruthy()
    expect(members!.findAll('[data-testid="data-row"]')).toHaveLength(20)
    expect(members!.text()).toContain("成员 01")
    expect(members!.text()).not.toContain("成员 25")
    const toggle = members!.get('[data-testid="report-table-toggle"]')
    expect(toggle.attributes("aria-expanded")).toBe("false")
    expect(toggle.text()).toContain("展开全部（25 行）")
    await toggle.trigger("click")
    const rows = members!.findAll('[data-testid="data-row"]')
    expect(rows).toHaveLength(25)
    expect(rows[0]!.text()).toContain("成员 01")
    expect(rows[24]!.text()).toContain("成员 25")
    expect(members!.get('[data-testid="report-table-toggle"]').attributes("aria-expanded")).toBe(
      "true",
    )
    await members!.get('[data-testid="report-table-toggle"]').trigger("click")
    expect(members!.findAll('[data-testid="data-row"]')).toHaveLength(20)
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
          note: "由后端注册表驱动",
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
        return HttpResponse.json(report)
      },
    })
    const router = await buildRouter()
    const wrapper = mountPage(router)
    await waitForReport(wrapper, "周报 · 2026-12-14")
    const cards = sectionCards(wrapper)
    expect(cards).toHaveLength(WEEK_SECTION_COUNT + 1)
    expect(cards.at(-1)!.text()).toContain("未来新增互动指标")
    expect(wrapper.text()).toContain("上期 80.0 · +19.9（+24.9%）")
    wrapper.unmount()
  })
})
