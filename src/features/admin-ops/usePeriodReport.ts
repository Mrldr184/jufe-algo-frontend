/**
 * 周期报告状态（无轮询、无 Pinia）：load(period, anchor) + 请求序号防过期响应 + retry。
 * - 加载中保留旧 report（换周期/刷新不闪空），由页面标 aria-busy；
 * - 失败丢弃旧 report，避免把上一周期数字误读成当前周期；403 走 forbidden；
 * - 序号只让最后一次请求落地（旧响应不覆盖新周期，也不能提前结束 loading）。
 */
import { ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { getPeriodReport, type PeriodReport, type PeriodReportKind } from "./reportApi"

export const usePeriodReport = () => {
  const report = ref<PeriodReport | null>(null)
  const loading = ref(true)
  const errorText = ref("")
  const forbidden = ref(false)
  let requestSeq = 0
  let lastPeriod: PeriodReportKind = "WEEK"
  let lastAnchor: string | undefined

  const load = async (period: PeriodReportKind, anchor?: string): Promise<void> => {
    const seq = ++requestSeq
    lastPeriod = period
    lastAnchor = anchor
    loading.value = true
    errorText.value = ""
    forbidden.value = false
    const result = await getPeriodReport(period, anchor)
    if (seq !== requestSeq) return
    loading.value = false
    if (result.problem) {
      report.value = null
      if (result.problem.status === 403) {
        forbidden.value = true
        return
      }
      errorText.value = problemMessage(result.problem)
      return
    }
    report.value = result.data
  }

  const retry = (): Promise<void> => load(lastPeriod, lastAnchor)

  return { report, loading, errorText, forbidden, load, retry }
}
