/**
 * features/admin-ops 周期报告传输层：GET /api/admin/period-reports（staff 只读 GET；路径沿用历史前缀）。
 *
 * 响应由后端一次聚合完成；前端只做格式化与渲染，不做二次统计/重算。
 * 403 由调用方转为 NoPermission；401 由全局 client 处理跳登录。
 */
import { client } from "@/shared/api/client"
import { call, fail, type ApiResult } from "@/shared/api/call"
import { toProblem } from "@/shared/api/problem"
import type { components } from "@/api/gen/types"

export type PeriodReport = components["schemas"]["PeriodReport"]
export type PeriodReportKind = components["schemas"]["PeriodReportKind"]
export type PeriodReportComparison = components["schemas"]["PeriodReportComparison"]
export type PeriodReportScope = components["schemas"]["PeriodReportScope"]
export type PeriodReportSection = components["schemas"]["PeriodReportSection"]
export type ReportComparisonBasis = components["schemas"]["ReportComparisonBasis"]
export type ReportSectionKind = components["schemas"]["ReportSectionKind"]
export type ReportSectionStatus = components["schemas"]["ReportSectionStatus"]
export type ReportMetricUnit = components["schemas"]["ReportMetricUnit"]
export type ReportMetric = components["schemas"]["ReportMetric"]
export type ReportBar = components["schemas"]["ReportBar"]
export type ReportSeriesPoint = components["schemas"]["ReportSeriesPoint"]
export type ReportColumnAlign = components["schemas"]["ReportColumnAlign"]
export type ReportTableColumn = components["schemas"]["ReportTableColumn"]
export type ReportTableRow = components["schemas"]["ReportTableRow"]

/** 周期报告（anchor 省略 = 上海今天；非法/未来由后端 400） */
export const getPeriodReport = async (
  period: PeriodReportKind,
  anchor?: string,
): Promise<ApiResult<PeriodReport>> => {
  try {
    return call(
      await client.GET("/api/admin/period-reports", {
        params: { query: anchor ? { period, anchor } : { period } },
      }),
    )
  } catch {
    return fail(toProblem({ detail: "无法连接服务，请稍后重试。" }, 0))
  }
}
