/**
 * 通用 section 渲染器：只按 kind/status 分发，不读 section.key；覆盖 4 种 kind、EMPTY、null≠0、长表。
 * comment 原样渲染一次：OK 在数据之后，EMPTY 作为空态描述（同一段文本只出现一次）。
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

const countOccurrences = (text: string, needle: string): number => text.split(needle).length - 1

const base = {
  key: "future_unknown_key",
  title: "未来新增的汇总块",
  kind: "METRICS" as const,
  status: "OK" as const,
  note: null as string | null,
  comment: "这是一条后端下发的数据点评。",
}

describe("报告通用 section 渲染器", () => {
  it("METRICS：展示后端指标值/上期/变化；null→—、0→0；数据之后只渲染一条原样 comment", () => {
    const metrics = [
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
    ]
    const wrapper = mountSection({
      ...base,
      metrics,
    })
    const values = wrapper.findAll('[data-testid="report-metric-value"]').map((node) => node.text())
    expect(values).toEqual(["4321", "—", "0"])
    expect(
      wrapper.findAll('[data-testid="report-metric-label"]').map((node) => node.text()),
    ).toEqual(metrics.map((metric) => metric.label))
    const changes = wrapper
      .findAll('[data-testid="report-metric-change"]')
      .map((node) => node.text())
    expect(changes[0]).toContain("4000")
    expect(changes[0]).toContain("321")
    expect(changes[0]).toContain("+8.0%")
    expect(changes[1]).toContain("0")
    const comments = wrapper.findAll('[data-testid="report-section-comment"]')
    expect(comments).toHaveLength(1)
    expect(comments[0]!.text()).toBe(base.comment)
    // 正常契约值 note:null 不被渲染成字面量
    expect(wrapper.text()).not.toContain("null")
    expect(wrapper.text()).not.toContain("[]")
    expect(wrapper.html().indexOf('data-testid="report-metrics"')).toBeLessThan(
      wrapper.html().indexOf('data-testid="report-section-comment"'),
    )
  })

  it("BARS：长 label 带 title/detail，值+share 展示；share=null 不显示百分号；comment 原样一行", () => {
    const comment = "分布类数据点评，含数字 12 与标点。"
    const longLabel = "一个很长很长的选项标签文本"
    const longDetail = "补充说明"
    const wrapper = mountSection({
      ...base,
      kind: "BARS",
      title: "自定义分布块",
      comment,
      bars: [
        {
          key: "long",
          label: longLabel,
          value: 12,
          share: 40.0,
          detail: longDetail,
        },
        { key: "other", label: "其他", value: 18, share: 60.0, detail: null },
        { key: "zero", label: "零值桶", value: 0, share: null, detail: null },
      ],
    })
    const rows = wrapper.findAll('[data-testid="report-bar"]')
    expect(rows).toHaveLength(3)
    expect(rows[0]!.find("[title]").attributes("title")).toBe(longLabel + " · " + longDetail)
    const firstValue = rows[0]!.get('[data-testid="report-bar-value"]').text()
    expect(firstValue).toContain("12")
    expect(firstValue).toContain("40.0%")
    const zeroValue = rows[2]!.get('[data-testid="report-bar-value"]').text()
    expect(zeroValue).toBe("0")
    expect(rows[2]!.text()).not.toContain("%")
    expect(wrapper.findAll('[data-testid="report-section-comment"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="report-section-comment"]').text()).toBe(comment)
  })

  it("SERIES：可聚焦分组有可读名称、0 不画柱；每日数据表常驻 DOM，按钮切换屏幕展开态", async () => {
    const series: ReportSeriesPoint[] = Array.from({ length: 7 }, (_, index) => ({
      date: "2026-12-" + String(14 + index).padStart(2, "0"),
      submits: index === 0 ? 0 : index * 10,
      ac_submits: index * 4,
      active_users: index + 1,
      solved_pairs: index * 3,
    }))
    const title = "自定义每日趋势"
    const comment = "趋势点评。"
    const wrapper = mountSection({
      ...base,
      kind: "SERIES",
      title,
      comment,
      series,
    })
    const chart = wrapper.get('[data-testid="report-series-chart"]')
    expect(chart.attributes("role")).toBe("group")
    expect(chart.attributes("tabindex")).toBe("0")
    expect(chart.attributes("aria-label")).toBe(title)
    expect(wrapper.findAll('[data-testid="report-series-point"]')).toHaveLength(7)
    expect(wrapper.findAll('[data-testid="report-series-bar"]')).toHaveLength(6)
    expect(wrapper.find("details").exists()).toBe(false)
    const details = wrapper.get('[data-testid="report-series-details"]')
    const headers = details.findAll('[data-testid="data-header"]')
    expect(headers.map((node) => node.attributes("data-column-key"))).toEqual([
      "date",
      "submits",
      "ac_submits",
      "active_users",
      "solved_pairs",
    ])
    expect(headers.every((node) => node.text().trim().length > 0)).toBe(true)
    // 未点开也在 DOM：打印/无脚本场景不吃屏幕折叠状态
    const dataRows = details.findAll('[data-testid="data-row"]')
    expect(dataRows).toHaveLength(7)
    expect(dataRows[0]!.text()).toContain("2026-12-14")
    expect(dataRows[0]!.text()).toContain("0")
    expect(dataRows[6]!.text()).toContain("2026-12-20")
    const toggle = wrapper.get('[data-testid="report-series-toggle"]')
    expect(toggle.text().trim().length).toBeGreaterThan(0)
    expect(toggle.attributes("aria-expanded")).toBe("false")
    expect(wrapper.get('[data-testid="report-series-table"]').classes()).toContain(
      "series-table--collapsed",
    )
    await toggle.trigger("click")
    expect(toggle.attributes("aria-expanded")).toBe("true")
    expect(wrapper.get('[data-testid="report-series-table"]').classes()).not.toContain(
      "series-table--collapsed",
    )
    expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(7)
    expect(wrapper.findAll('[data-testid="report-section-comment"]')[0]!.text()).toBe(comment)
  })

  it("TABLE：全量 25 行常驻 DOM；屏幕折叠用行 class 标出第 21 行起，展开/收起只切该状态", async () => {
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
    const comment = "表格点评。"
    const wrapper = mountSection({
      ...base,
      kind: "TABLE",
      title: "自定义长表",
      comment,
      columns,
      rows,
    })
    expect(wrapper.findAll('[data-testid="data-header"]').map((node) => node.text())).toEqual(
      columns.map((column) => column.label),
    )
    const all = wrapper.findAll('[data-testid="data-row"]')
    expect(all).toHaveLength(25)
    expect(all[1]!.text()).toContain("—")
    expect(all[24]!.text()).toContain(String(rows[24]!.cells[1]))
    // 折叠状态类标记第 21 行起在屏幕隐藏，属可见性状态断言
    const hiddenCount = () =>
      wrapper
        .findAll('[data-testid="data-row"]')
        .filter((row) => row.classes("report-row--after-preview")).length
    expect(hiddenCount()).toBe(5)
    expect(all.slice(0, 20).every((row) => !row.classes("report-row--after-preview"))).toBe(true)
    const toggle = wrapper.get('[data-testid="report-table-toggle"]')
    expect(toggle.attributes("aria-expanded")).toBe("false")
    expect(toggle.text().trim().length).toBeGreaterThan(0)
    await toggle.trigger("click")
    expect(hiddenCount()).toBe(0)
    expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(25)
    expect(wrapper.get('[data-testid="report-table-toggle"]').attributes("aria-expanded")).toBe(
      "true",
    )
    await wrapper.get('[data-testid="report-table-toggle"]').trigger("click")
    expect(hiddenCount()).toBe(5)
    expect(wrapper.findAll('[data-testid="data-row"]')).toHaveLength(25)
    expect(wrapper.findAll('[data-testid="report-section-comment"]')).toHaveLength(1)
    expect(wrapper.get('[data-testid="report-section-comment"]').text()).toBe(comment)
  })

  it("EMPTY：按 status 优先隐藏载荷；comment 作为空态描述只渲染一次，不把空态渲染成 0", () => {
    const comment = "本期没有符合条件的记录。"
    const hiddenLabel = "不应渲染"
    const wrapper = mountSection({
      ...base,
      status: "EMPTY",
      comment,
      metrics: [
        {
          key: "should_not_render",
          label: hiddenLabel,
          value: 0,
          unit: "COUNT",
          previous: null,
          delta_absolute: null,
          delta_percent: null,
        },
      ],
    })
    expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(true)
    const comments = wrapper.findAll('[data-testid="report-section-comment"]')
    expect(comments).toHaveLength(1)
    expect(comments[0]!.text()).toBe(comment)
    expect(countOccurrences(wrapper.text(), comment)).toBe(1)
    expect(wrapper.text()).toContain(base.title)
    expect(wrapper.find('[data-testid="report-metrics"]').exists()).toBe(false)
    expect(wrapper.text()).not.toContain(hiddenLabel)
  })

  it("OK 但载荷为空（防御分支）：只显示标题与一条 comment，不出现空表/暂无数据", () => {
    for (const section of [
      { ...base, kind: "TABLE" as const, columns: [], rows: [], comment: "空表防御点评。" },
      { ...base, kind: "SERIES" as const, series: [], comment: "空趋势防御点评。" },
      { ...base, kind: "BARS" as const, bars: [], comment: "空条防御点评。" },
      { ...base, kind: "METRICS" as const, metrics: [], comment: "空指标防御点评。" },
    ]) {
      const wrapper = mountSection(section)
      expect(wrapper.findAll('[data-testid="report-section-comment"]')).toHaveLength(1)
      expect(wrapper.findAll('[data-testid="report-section-comment"]')[0]!.text()).toBe(
        section.comment,
      )
      expect(wrapper.find('[data-testid="empty-state"]').exists()).toBe(false)
      expect(wrapper.find('[data-testid="data-row"]').exists()).toBe(false)
      expect(wrapper.text()).toContain(section.comment)
    }
  })

  it("旧字段哨兵：note 非空也不被渲染；不显示哨兵、null、[] 或额外说明行", () => {
    const legacyNote = "旧口径哨兵"
    const okComment = "唯一展示的点评。"
    const okSection: PeriodReportSection = {
      ...base,
      note: legacyNote,
      comment: okComment,
      metrics: [
        {
          key: "submits",
          label: "提交次数",
          value: 12,
          unit: "COUNT",
          previous: 8,
          delta_absolute: 4,
          delta_percent: 50.0,
        },
      ],
    }
    const ok = mountSection(okSection)
    expect(ok.text()).toContain(okComment)
    expect(ok.text()).not.toContain(legacyNote)
    expect(ok.text()).not.toContain("null")
    expect(ok.text()).not.toContain("[]")
    expect(countOccurrences(ok.text(), okSection.comment)).toBe(1)
    expect(ok.findAll('[data-testid="report-section-comment"]')).toHaveLength(1)
    expect(ok.html()).not.toContain(legacyNote)

    const emptyComment = "空态仍然只显示这句。"
    const emptySection: PeriodReportSection = {
      ...base,
      status: "EMPTY",
      note: legacyNote,
      comment: emptyComment,
      metrics: [],
    }
    const empty = mountSection(emptySection)
    expect(empty.text()).toContain(emptyComment)
    expect(empty.text()).not.toContain(legacyNote)
    expect(empty.text()).not.toContain("null")
    expect(empty.text()).not.toContain("[]")
    const emptyComments = empty.findAll('[data-testid="report-section-comment"]')
    expect(emptyComments).toHaveLength(1)
    expect(emptyComments[0]!.text()).toBe(emptyComment)
    expect(countOccurrences(empty.text(), emptyComment)).toBe(1)
    expect(empty.html()).not.toContain(legacyNote)
  })
})
