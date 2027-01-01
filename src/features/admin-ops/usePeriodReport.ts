/**
 * 周期报告状态（无轮询、无 Pinia）：load(period, anchor) + 请求序号防过期响应 + retry。
 * - 加载中保留旧 report（换周期/刷新不闪空），由页面标 aria-busy；
 * - 失败丢弃旧 report，避免把上一周期数字误读成当前周期；403 走 forbidden；
 * - 序号只让最后一次请求落地（旧响应不覆盖新周期，也不能提前结束 loading）。
 */
import { ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { useRequest } from "@/shared/composables/useRequest"
import { getPeriodReport, type PeriodReport, type PeriodReportKind } from "./reportApi"

export const usePeriodReport = () => {
  const forbidden = ref(false)
  const {
    data: report,
    loading,
    errorText,
    run,
  } = useRequest<PeriodReport>({
    initialLoading: true,
    errorTextOf: (problem) => (problem.status === 403 ? "" : problemMessage(problem)),
    onError: (problem) => {
      if (problem.status === 403) forbidden.value = true
    },
  })
  let lastPeriod: PeriodReportKind = "WEEK"
  let lastAnchor: string | undefined

  const load = async (period: PeriodReportKind, anchor?: string): Promise<void> => {
    lastPeriod = period
    lastAnchor = anchor
    forbidden.value = false
    await run(() => getPeriodReport(period, anchor))
  }

  const retry = (): Promise<void> => load(lastPeriod, lastAnchor)

  return { report, loading, errorText, forbidden, load, retry }
}
