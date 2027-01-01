import { describe, expect, it } from "vitest"
import {
  ALL_SECTION_DEFS,
  MONTH_SECTION_COUNT,
  WEEK_SECTION_COUNT,
  buildAllEmptyPeriodReport,
  buildPeriodReport,
} from "./msw/periodReportFixture"
import {
  PERIOD_REPORT_VISUAL,
  PERIOD_REPORT_VISUAL_ALL_EMPTY,
  PERIOD_REPORT_VISUAL_ALL_EMPTY_WEEK,
  PERIOD_REPORT_VISUAL_WEEK,
} from "../../e2e/visual/reportMocks"

interface FixtureSection {
  key: string
  title: string
  kind: string
  status: string
  comment: string
  columns?: ReadonlyArray<{ key: string; label: string; align: string }>
  rows?: ReadonlyArray<{ cells: ReadonlyArray<string | null> }>
}

const columnsOf = (section: FixtureSection) =>
  (section.columns ?? []).map((column) => ({
    key: column.key,
    label: column.label,
    align: column.align,
  }))

const REMOVED_OPS_SECTIONS = [
  { key: "export_activity", title: "导出作业" },
  { key: "ops_actions", title: "操作日志分布" },
  { key: "source_health", title: "上游数据源新鲜度" },
] as const

describe("周报月报双夹具一致性", () => {
  it("段数与后端合同一致：周报 30 / 月报 31，两个夹具 key/title/kind/status 同序", () => {
    expect(WEEK_SECTION_COUNT).toBe(30)
    expect(MONTH_SECTION_COUNT).toBe(31)
    const expectedKeys = ALL_SECTION_DEFS.map((item) => item.key)
    const cases: Array<[FixtureSection[], FixtureSection[]]> = [
      [PERIOD_REPORT_VISUAL.sections, buildPeriodReport("MONTH").sections],
      [PERIOD_REPORT_VISUAL_WEEK.sections, buildPeriodReport("WEEK").sections],
      [PERIOD_REPORT_VISUAL_ALL_EMPTY.sections, buildAllEmptyPeriodReport("MONTH").sections],
      [PERIOD_REPORT_VISUAL_ALL_EMPTY_WEEK.sections, buildAllEmptyPeriodReport("WEEK").sections],
    ]
    for (const [visual, unit] of cases) {
      const keys = visual.map((section) => section.key)
      expect(unit.map((section) => section.key)).toEqual(keys)
      expect(
        visual.map((section) => [section.key, section.title, section.kind, section.status]),
      ).toEqual(unit.map((section) => [section.key, section.title, section.kind, section.status]))
      expect(visual.map((section) => section.comment)).toEqual(
        unit.map((section) => section.comment),
      )
    }
    expect(PERIOD_REPORT_VISUAL.sections.map((section) => section.key)).toEqual(expectedKeys)
    expect(PERIOD_REPORT_VISUAL_WEEK.sections.map((section) => section.key)).toEqual(
      expectedKeys.filter((key) => key !== "submit_weekday_distribution"),
    )
    // 最后一段是「同步作业」；已删除的运维三节不出现在任何夹具或构造结果里
    expect(PERIOD_REPORT_VISUAL.sections[PERIOD_REPORT_VISUAL.sections.length - 1]?.key).toBe(
      "sync_activity",
    )
    expect(
      PERIOD_REPORT_VISUAL_WEEK.sections[PERIOD_REPORT_VISUAL_WEEK.sections.length - 1]?.key,
    ).toBe("sync_activity")
    for (const removed of REMOVED_OPS_SECTIONS) {
      const removedReason = "段定义不应包含 " + removed.key
      expect(expectedKeys, removedReason).not.toContain(removed.key)
      for (const sections of cases.flatMap(([visual, unit]) => [visual, unit])) {
        expect(
          sections.map((section) => section.key),
          "夹具不应包含已删除段：" + removed.key,
        ).not.toContain(removed.key)
        expect(
          sections.map((section) => section.title),
          "夹具不应包含已删除段标题：" + removed.title,
        ).not.toContain(removed.title)
      }
    }
    const reports = [
      buildPeriodReport("MONTH"),
      buildPeriodReport("WEEK"),
      buildAllEmptyPeriodReport("MONTH"),
      buildAllEmptyPeriodReport("WEEK"),
    ]
    for (const report of reports) {
      expect(report.sections.map((section) => section.key)).not.toEqual(
        expect.arrayContaining(REMOVED_OPS_SECTIONS.map((removed) => removed.key)),
      )
      expect(report.sections[report.sections.length - 1]?.key).toBe("sync_activity")
      expect(report.sections).toHaveLength(report.period === "WEEK" ? 30 : 31)
    }
  })

  it("学生训练两节保留且相邻：行政班表现、选课班表现，各三列", () => {
    for (const sections of [
      PERIOD_REPORT_VISUAL.sections,
      PERIOD_REPORT_VISUAL_WEEK.sections,
      buildPeriodReport("MONTH").sections,
      buildPeriodReport("WEEK").sections,
    ]) {
      const keys = sections.map((section) => section.key)
      const adminIndex = keys.indexOf("admin_classes")
      expect(adminIndex).toBeGreaterThanOrEqual(0)
      expect(keys[adminIndex + 1]).toBe("elective_classes")
    }
  })

  it("表格列/行形状不漂移：两节班级表现仅三列，各行单元格数与列头一致", () => {
    for (const [visual, unit] of [
      [PERIOD_REPORT_VISUAL.sections, buildPeriodReport("MONTH").sections],
      [PERIOD_REPORT_VISUAL_WEEK.sections, buildPeriodReport("WEEK").sections],
    ] as Array<[FixtureSection[], FixtureSection[]]>) {
      for (const section of unit) {
        if (section.kind !== "TABLE" || section.status !== "OK") continue
        const visualSection = visual.find((item) => item.key === section.key)!
        expect(columnsOf(visualSection), section.key).toEqual(columnsOf(section))
        expect(visualSection.rows?.length ?? 0, section.key).toBeGreaterThan(0)
        expect(section.rows?.length ?? 0, section.key).toBeGreaterThan(0)
        for (const row of [...visualSection.rows!, ...section.rows!]) {
          const widthReason = section.key + " 行宽"
          expect(row.cells.length, widthReason).toBe(visualSection.columns?.length)
        }
      }
      const visualClasses = visual.filter(
        (section) => section.key === "admin_classes" || section.key === "elective_classes",
      )
      for (const section of visualClasses) {
        expect(columnsOf(section).map((column) => column.label)).toEqual([
          "班级",
          "活跃率",
          "去重 AC 题次",
        ])
      }
    }
    expect(
      PERIOD_REPORT_VISUAL.sections.find((section) => section.key === "admin_classes")?.rows,
    ).toHaveLength(25)
    expect(
      buildPeriodReport("MONTH").sections.find((section) => section.key === "admin_classes")?.rows,
    ).toHaveLength(2)
  })
})
