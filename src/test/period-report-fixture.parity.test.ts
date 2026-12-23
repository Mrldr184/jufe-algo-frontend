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

describe("周报月报双夹具一致性", () => {
  it("段数与后端合同一致：周报 33 / 月报 34，两个夹具 key/title/kind/status 同序", () => {
    expect(WEEK_SECTION_COUNT).toBe(33)
    expect(MONTH_SECTION_COUNT).toBe(34)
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
    expect(PERIOD_REPORT_VISUAL.sections.map((section) => section.title).slice(-3)).toEqual([
      "导出作业",
      "操作日志分布",
      "上游数据源新鲜度",
    ])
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
          expect(row.cells.length, section.key + " 行宽").toBe(visualSection.columns?.length)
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
