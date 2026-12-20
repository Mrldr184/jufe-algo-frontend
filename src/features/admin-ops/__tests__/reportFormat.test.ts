/**
 * 周期报告纯函数：指标/变化/空值格式化，锚点校验与周期/日历算术。
 */
import { describe, expect, it } from "vitest"
import {
  addCalendarDays,
  canGoNextPeriod,
  comparisonBasisLabel,
  formatCell,
  formatComparisonLine,
  formatDelta,
  formatMetricComparison,
  formatMetricValue,
  formatPeriodRange,
  formatReportDateRange,
  formatReportExportTitle,
  formatReportKindLabel,
  formatReportPrintMeta,
  formatReportScopeLine,
  formatReportWindowLine,
  formatShanghaiDateTime,
  isCurrentPeriod,
  isValidAnchor,
  normalizePeriodAnchor,
  stepAnchor,
  todayShanghaiDate,
} from "../reportFormat"
import type { ReportMetric } from "../reportApi"

const metric = (overrides: Partial<ReportMetric> = {}): ReportMetric => ({
  key: "m",
  label: "指标",
  value: 1,
  unit: "COUNT",
  previous: null,
  delta_absolute: null,
  delta_percent: null,
  ...overrides,
})

describe("锚点校验与上海日期", () => {
  it("只接受真实存在的 YYYY-MM-DD", () => {
    expect(isValidAnchor("2026-12-19")).toBe(true)
    expect(isValidAnchor("2024-02-29")).toBe(true)
    expect(isValidAnchor("2026-02-29")).toBe(false)
    expect(isValidAnchor("2026-02-30")).toBe(false)
    expect(isValidAnchor("2026-13-01")).toBe(false)
    expect(isValidAnchor("2026-04-31")).toBe(false)
    expect(isValidAnchor("2026-2-3")).toBe(false)
    expect(isValidAnchor("not-a-date")).toBe(false)
    expect(isValidAnchor("")).toBe(false)
    expect(isValidAnchor(null)).toBe(false)
    expect(isValidAnchor(20261219)).toBe(false)
  })

  it("今天按 Asia/Shanghai 计算（UTC 跨日不提前一天）", () => {
    expect(todayShanghaiDate(new Date("2026-12-19T10:05:00Z"))).toBe("2026-12-19")
    expect(todayShanghaiDate(new Date("2026-12-20T23:30:00Z"))).toBe("2026-12-21")
    expect(todayShanghaiDate(new Date("2026-12-31T16:00:00Z"))).toBe("2027-01-01")
  })
})

describe("周期锚点算术", () => {
  it("WEEK 归一到周一，MONTH 归一到当月 1 日", () => {
    expect(normalizePeriodAnchor("WEEK", "2026-12-16")).toBe("2026-12-14")
    expect(normalizePeriodAnchor("WEEK", "2026-12-14")).toBe("2026-12-14")
    expect(normalizePeriodAnchor("WEEK", "2026-12-20")).toBe("2026-12-14")
    expect(normalizePeriodAnchor("WEEK", "2027-01-01")).toBe("2026-12-28")
    expect(normalizePeriodAnchor("MONTH", "2026-12-19")).toBe("2026-12-01")
    expect(normalizePeriodAnchor("MONTH", "2024-02-29")).toBe("2024-02-01")
    expect(normalizePeriodAnchor("WEEK", "bad")).toBe("")
  })

  it("stepAnchor 跨周/跨月/跨年", () => {
    expect(stepAnchor("WEEK", "2026-12-14", -1)).toBe("2026-12-07")
    expect(stepAnchor("WEEK", "2026-12-14", 1)).toBe("2026-12-21")
    expect(stepAnchor("WEEK", "2026-12-30", 1)).toBe("2027-01-04")
    expect(stepAnchor("MONTH", "2026-01-15", 1)).toBe("2026-02-01")
    expect(stepAnchor("MONTH", "2026-01-31", -1)).toBe("2025-12-01")
    expect(stepAnchor("MONTH", "2026-12-01", 1)).toBe("2027-01-01")
    expect(stepAnchor("MONTH", "2027-01-01", -1)).toBe("2026-12-01")
    expect(addCalendarDays("2024-02-28", 1)).toBe("2024-02-29")
    expect(addCalendarDays("2024-12-31", 1)).toBe("2025-01-01")
  })

  it("当前周期与下一期可用性由上海今天判断", () => {
    expect(isCurrentPeriod("WEEK", "2026-12-14", "2026-12-19")).toBe(true)
    expect(isCurrentPeriod("WEEK", "2026-12-07", "2026-12-19")).toBe(false)
    expect(isCurrentPeriod("MONTH", "2026-12-01", "2026-12-19")).toBe(true)
    expect(isCurrentPeriod("MONTH", "2026-11-01", "2026-12-19")).toBe(false)
    expect(canGoNextPeriod("WEEK", "2026-12-14", "2026-12-19")).toBe(false)
    expect(canGoNextPeriod("WEEK", "2026-12-07", "2026-12-19")).toBe(true)
    expect(canGoNextPeriod("WEEK", "2026-12-07", "2026-12-14")).toBe(true)
    expect(canGoNextPeriod("WEEK", "2026-12-14", "2026-12-14")).toBe(false)
    expect(canGoNextPeriod("MONTH", "2026-12-01", "2026-12-19")).toBe(false)
    expect(canGoNextPeriod("MONTH", "2026-11-01", "2026-12-19")).toBe(true)
  })

  it("周期区间文案区分周报与月报", () => {
    expect(formatPeriodRange("WEEK", "2026-12-16")).toBe("2026-12-14 周一 — 2026-12-20 周日")
    expect(formatPeriodRange("WEEK", "2026-12-28")).toBe("2026-12-28 周一 — 2027-01-03 周日")
    expect(formatPeriodRange("MONTH", "2026-12-19")).toBe("2026-12-01 — 2026-12-31")
    expect(formatPeriodRange("MONTH", "2024-02-10")).toBe("2024-02-01 — 2024-02-29")
    expect(formatReportKindLabel("WEEK")).toBe("周报")
    expect(formatReportKindLabel("MONTH")).toBe("月报")
  })
})

describe("窗口与比较文案", () => {
  it("RFC3339 转上海时刻（仅数值，不带时区字样）", () => {
    expect(formatShanghaiDateTime("2026-12-19T10:05:00Z")).toBe("2026-12-19 18:05")
    expect(formatShanghaiDateTime("2026-12-13T16:00:00Z")).toBe("2026-12-14 00:00")
    expect(formatShanghaiDateTime("bad")).toBe("—")
  })

  it("比较口径两态与纯日期区间：右开边界不把次日算进上期", () => {
    expect(comparisonBasisLabel("PREVIOUS_PERIOD")).toBe("上一完整周期")
    expect(comparisonBasisLabel("PREVIOUS_SAME_SPAN")).toBe("上期同期")
    expect(comparisonBasisLabel("FUTURE_BASIS")).toBe("FUTURE_BASIS")
    expect(
      formatComparisonLine({
        basis: "PREVIOUS_SAME_SPAN",
        starts_at: "2026-12-06T16:00:00Z",
        ends_at: "2026-12-13T16:00:00Z",
        window_end: "2026-12-13T10:05:00Z",
      }),
    ).toBe("对比上期同期：2026-12-07 — 2026-12-13")
    expect(
      formatComparisonLine({
        basis: "PREVIOUS_PERIOD",
        starts_at: "2026-11-29T16:00:00Z",
        ends_at: "2026-12-06T16:00:00Z",
        window_end: "2026-12-06T16:00:00Z",
      }),
    ).toBe("对比上一完整周期：2026-11-30 — 2026-12-06")
    expect(
      formatComparisonLine({
        basis: "PREVIOUS_SAME_SPAN",
        starts_at: "bad",
        ends_at: "bad",
        window_end: "bad",
      }),
    ).toBe("对比上期同期：— — —")
  })

  it("汇总卡窗口行：状态并入，仅进行中追加数据截至", () => {
    expect(
      formatReportWindowLine({
        period: "WEEK",
        anchor_date: "2026-12-14",
        is_complete: false,
        window_end: "2026-12-19T10:05:00Z",
      }),
    ).toBe("周期 2026-12-14 周一 — 2026-12-20 周日 · 进行中 · 数据截至 2026-12-19 18:05")
    expect(
      formatReportWindowLine({
        period: "WEEK",
        anchor_date: "2026-12-07",
        is_complete: true,
        window_end: "2026-12-14T00:00:00+08:00",
      }),
    ).toBe("周期 2026-12-07 周一 — 2026-12-13 周日 · 已结束")
    expect(
      formatReportWindowLine({
        period: "MONTH",
        anchor_date: "2026-12-01",
        is_complete: true,
        window_end: "2026-12-31T16:00:00Z",
      }),
    ).toBe("周期 2026-12-01 — 2026-12-31 · 已结束")
  })
})

describe("打印标题区 / 导出文件名", () => {
  it("周 / 月周期纯日期区间（跨年、闰年）", () => {
    expect(formatReportDateRange("WEEK", "2026-12-14")).toBe("2026-12-14 — 2026-12-20")
    expect(formatReportDateRange("WEEK", "2026-12-28")).toBe("2026-12-28 — 2027-01-03")
    expect(formatReportDateRange("WEEK", "2027-01-01")).toBe("2026-12-28 — 2027-01-03")
    expect(formatReportDateRange("MONTH", "2026-12-16")).toBe("2026-12-01 — 2026-12-31")
    expect(formatReportDateRange("MONTH", "2024-02-10")).toBe("2024-02-01 — 2024-02-29")
    expect(formatReportDateRange("WEEK", "bad")).toBe("—")
  })

  it("导出默认文件名：只读报告快照里的 period + anchor_date", () => {
    expect(formatReportExportTitle({ period: "WEEK", anchor_date: "2026-12-14" })).toBe(
      "JUFE-Algo_周报_2026-12-14_2026-12-20",
    )
    expect(formatReportExportTitle({ period: "WEEK", anchor_date: "2026-12-28" })).toBe(
      "JUFE-Algo_周报_2026-12-28_2027-01-03",
    )
    expect(formatReportExportTitle({ period: "MONTH", anchor_date: "2026-12-01" })).toBe(
      "JUFE-Algo_月报_2026-12",
    )
    expect(formatReportExportTitle({ period: "MONTH", anchor_date: "2024-02-01" })).toBe(
      "JUFE-Algo_月报_2024-02",
    )
  })

  it("范围行：可统计成员 / 活跃成员 / 仅非空 excluded_platforms 追加不含 X", () => {
    expect(
      formatReportScopeLine({
        eligible_members: 512,
        active_members: 310,
        excluded_platforms: ["LEETCODE"],
      }),
    ).toBe("可统计成员 512 人 · 活跃成员 310 人 · 不含力扣")
    expect(
      formatReportScopeLine({ eligible_members: 0, active_members: 0, excluded_platforms: [] }),
    ).toBe("可统计成员 0 人 · 活跃成员 0 人")
  })

  it("打印元信息：已结束不带数据截至；进行中含数据截至与生成于", () => {
    expect(
      formatReportPrintMeta({
        is_complete: true,
        window_end: "2026-12-14T00:00:00+08:00",
        generated_at: "2026-12-19T10:05:00Z",
      }),
    ).toBe("本期已结束 · 生成于 2026-12-19 18:05")
    expect(
      formatReportPrintMeta({
        is_complete: false,
        window_end: "2026-12-19T10:05:00Z",
        generated_at: "2026-12-19T10:05:00Z",
      }),
    ).toBe("本期进行中 · 数据截至 2026-12-19 18:05 · 生成于 2026-12-19 18:05")
  })
})

describe("指标值与变化格式化", () => {
  it("COUNT/PERCENT/DECIMAL 与 null 语义", () => {
    expect(formatMetricValue(metric({ value: 4321, unit: "COUNT" }))).toBe("4321")
    expect(formatMetricValue(metric({ value: 0, unit: "COUNT" }))).toBe("0")
    expect(formatMetricValue(metric({ value: null, unit: "COUNT" }))).toBe("—")
    expect(formatMetricValue(metric({ value: 41.3, unit: "PERCENT" }))).toBe("41.3%")
    expect(formatMetricValue(metric({ value: null, unit: "PERCENT" }))).toBe("—")
    expect(formatMetricValue(metric({ value: 13.9, unit: "DECIMAL" }))).toBe("13.9")
    expect(formatMetricValue(metric({ value: null, unit: "DECIMAL" }))).toBe("—")
  })

  it("变化按单位区分：绝对/相对变化、百分点、null 不显示", () => {
    expect(
      formatDelta(
        metric({
          value: 4321,
          unit: "COUNT",
          previous: 4000,
          delta_absolute: 321,
          delta_percent: 8,
        }),
      ),
    ).toBe("+321（+8.0%）")
    expect(
      formatDelta(
        metric({
          value: 88,
          unit: "COUNT",
          previous: 100,
          delta_absolute: -12,
          delta_percent: -12,
        }),
      ),
    ).toBe("-12（-12.0%）")
    expect(
      formatDelta(
        metric({ value: 5, unit: "COUNT", previous: 0, delta_absolute: 5, delta_percent: null }),
      ),
    ).toBe("+5")
    expect(
      formatDelta(
        metric({
          value: 41.3,
          unit: "PERCENT",
          previous: 40.7,
          delta_absolute: 0.6,
          delta_percent: null,
        }),
      ),
    ).toBe("+0.6 个百分点")
    expect(
      formatDelta(
        metric({
          value: 40.1,
          unit: "PERCENT",
          previous: 40.7,
          delta_absolute: -0.6,
          delta_percent: null,
        }),
      ),
    ).toBe("-0.6 个百分点")
    expect(
      formatDelta(
        metric({
          value: 13.9,
          unit: "DECIMAL",
          previous: 12.9,
          delta_absolute: 1,
          delta_percent: 7.8,
        }),
      ),
    ).toBe("+1.0（+7.8%）")
    expect(formatDelta(metric({ delta_absolute: null }))).toBe("")
  })

  it("指标下方一行组合上期与变化；缺失不伪造", () => {
    expect(
      formatMetricComparison(
        metric({
          value: 4321,
          unit: "COUNT",
          previous: 4000,
          delta_absolute: 321,
          delta_percent: 8,
        }),
      ),
    ).toBe("上期 4000 · +321（+8.0%）")
    expect(
      formatMetricComparison(
        metric({ value: 41.3, unit: "PERCENT", previous: 40.7, delta_absolute: 0.6 }),
      ),
    ).toBe("上期 40.7% · +0.6 个百分点")
    expect(formatMetricComparison(metric({ previous: 10, delta_absolute: null }))).toBe("上期 10")
    expect(formatMetricComparison(metric({ previous: null, delta_absolute: 2 }))).toBe("+2")
    expect(formatMetricComparison(metric({ previous: null, delta_absolute: null }))).toBe("")
  })

  it("表格单元格 null/undefined→—，其余原样", () => {
    expect(formatCell(null)).toBe("—")
    expect(formatCell(undefined)).toBe("—")
    expect(formatCell("0")).toBe("0")
    expect(formatCell("+3")).toBe("+3")
    expect(formatCell("新上榜")).toBe("新上榜")
    expect(formatCell("")).toBe("")
  })
})
