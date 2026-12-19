/**
 * 通用 section 渲染器：只按 kind/status 分发，不读 section.key；覆盖 4 种 kind、EMPTY、null≠0、长表。
 */
import { describe, expect, it } from "vitest"
import { mount } from "@vue/test-utils"
import ReportSectionCard from "../components/report/ReportSectionCard.vue"
import type { PeriodReportSection, ReportSeriesPoint } from "../reportApi"

const mountSection = (section: PeriodReportSection) =>
  mount(ReportSectionCard, {
    props: { section },
    global: { stubs: { "font-awesome-icon": true } },
  })

const base = {
  key: "future_unknown_key",
  title: "未来新增的汇总块",
  kind: "METRICS" as const,
  status: "OK" as const,
  note: null,
}

describe("报告通用 section 渲染器", () => {
  it("METRICS：展示后端指标值/上期/变化；null→—、0→0", () => {
    const wrapper = mountSection({
      ...base,
      metrics: [
        {
          key: "submits",
          label: "提交次数",
          value: 4321,
          unit: "COUNT",
          previous: 4000,
          delta_absolute: 321,
          delta_percent: 8.0,
        },
        {
          key: "ac_rate",
          label: "AC 率",
          value: null,
          unit: "PERCENT",
          previous: null,
          delta_absolute: null,
          delta_percent: null,
        },
        {
          key: "zero_metric",
          label: "零值指标",
          value: 0,
          unit: "COUNT",
          previous: 0,
          delta_absolute: 0,
          delta_percent: null,
        },
      ],
    })
    const values = wrapper.findAll('[data-testid="report-metric-value"]').map((node) => node.text())
    expect(values).toEqual(["4321", "—", "0"])
    expect(wrapper.text()).toContain("提交次数")
    expect(wrapper.text()).toContain("上期 4000 · +321（+8.0%）")
    expect(wrapper.text()).toContain("上期 0")
  })

  it("BARS：长 label 带 title/detail，值+share 展示；share=null 不显示百分号", () => {
    const wrapper = mountSection({
      ...base,
      kind: "BARS",
      title: "自定义分布块",
      note: "分布口径说明",
      bars: [
        {
          key: "long",
          label: "一个很长很长的选项标签文本",
          value: 12,
          share: 40.0,
          detail: "补充说明",
        },
        { key: "other", label: "其他", value: 18, share: 60.0, detail: null },
        { key: "zero", label: "零值桶", value: 0, share: null, detail: null },
      ],
    })
    const rows = wrapper.findAll('[data-testid="report-bar"]')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.find("[title]").attributes("title")).toContain("一个很长很长的选项标签文本")
    expect(rows[0]!.find("[title]").attributes("title")).toContain("补充说明")
    const firstValue = rows[0]!.get('[data-testid="report-bar-value"]').text()
    expect(firstValue).toContain("12")
    expect(firstValue).toContain("40.0%")
    const zeroValue = rows[2]!.get('[data-testid="report-bar-value"]').text()
    expect(zeroValue).toBe("0")
    expect(rows[2]!.text()).not.toContain("%")
    expect(wrapper.text()).toContain("分布口径说明")
  })

  it("SERIES：可聚焦分组有可读名称、0 不画柱、details 内提供完整数据表", () => {
    const series: ReportSeriesPoint[] = Array.from({ length: 7 }, (_, index) => ({
      date: "2026-12-" + String(14 + index).padStart(2, "0"),
      submits: index === 0 ? 0 : index * 10,
      ac_submits: index * 4,
      active_users: index + 1,
      solved_pairs: index * 3,
    }))
    const wrapper = mountSection({
      ...base,
      kind: "SERIES",
      title: "自定义每日趋势",
      note: "趋势口径",
      series,
    })
    const chart = wrapper.get('[data-testid="report-series-chart"]')
    expect(chart.attributes("role")).toBe("group")
    expect(chart.attributes("tabindex")).toBe("0")
    expect(chart.attributes("aria-label")).toBe("自定义每日趋势")
    expect(wrapper.findAll('[data-testid="report-series-point"]')).toHaveLength(7)
    expect(wrapper.findAll('[data-testid="report-series-bar"]')).toHaveLength(6)
    const details = wrapper.get('[data-testid="report-series-details"]')
    expect(details.find("summary").text()).toContain("查看每日数据表")
    expect(details.findAll('[data-testid="data-header"]').map((node) => node.text())).toEqual([
      "日期",
      "提交",
      "AC",
      "活跃成员",
      "去重 AC",
    ])
    const dataRows = details.findAll('[data-testid="data-row"]')
    expect(dataRows).toHaveLength(7)
    expect(dataRows[0]!.text()).toContain("2026-12-14")
    expect(dataRows[0]!.text()).toContain("0")
    expect(dataRows[6]!.text()).toContain("2026-12-20")
  })

  it("TABLE：columns→表头、null→—、长表默认 20 行并可展开/收起到全量", async () => {
    const columns = [
      { key: "rank", label: "序号", align: "RIGHT" as const },
      { key: "name", label: "成员", align: "LEFT" as const },
      { key: "change", label: "变化", align: "RIGHT" as const },
    ]
    const rows = Array.from({ length: 25 }, (_, index) => ({
      cells: [
        String(index + 1),
        "成员 " + String(index + 1).padStart(2, "0"),
        index === 1 ? null : "+" + String(index),
      ],
    }))
    const wrapper = mountSection({
      ...base,
      kind: "TABLE",
      title: "自定义长表",
      note: "表格口径",
      columns,
      rows,
    })
    expect(wrapper.findAll('[data-testid="data-header"]').map((node) => node.text())).toEqual([
      "序号",
      "成员",
      "变化",
    ])
    expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(20)
    expect(wrapper.findAll('[data-testid="data-row"]')[1]!.text()).toContain("—")
    const toggle = wrapper.get('[data-testid="report-table-toggle"]')
    expect(toggle.attributes("aria-expanded")).toBe("false")
    expect(toggle.text()).toContain("展开全部（25 行）")
    await toggle.trigger("click")
    const expandedRows = wrapper.findAll('[data-testid="data-row"]')
    expect(expandedRows).toHaveLength(25)
    expect(expandedRows[0]!.text()).toContain("成员 01")
    expect(expandedRows[24]!.text()).toContain("成员 25")
    expect(wrapper.get('[data-testid="report-table-toggle"]').attributes("aria-expanded")).toBe(
      "true",
    )
    await wrapper.get('[data-testid="report-table-toggle"]').trigger("click")
    expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(20)
  })

  it("EMPTY：按 status 优先隐藏载荷，保留标题与 note；不把空态渲染成 0", () => {
    const wrapper = mountSection({
      ...base,
      status: "EMPTY",
      note: "本期没有符合条件的记录",
      metrics: [
        {
          key: "should_not_render",
          label: "不应渲染",
          value: 0,
          unit: "COUNT",
          previous: null,
          delta_absolute: null,
          delta_percent: null,
        },
      ],
    })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    expect(wrapper.text()).toContain("未来新增的汇总块")
    expect(wrapper.text()).toContain("本期没有符合条件的记录")
    expect(wrapper.find('[data-testid="report-metrics"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain("不应渲染")
  })
})
