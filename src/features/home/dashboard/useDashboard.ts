/**
 * 首页六项统计五态：loading / error / empty / data + 后台刷新保留旧数据。
 *
 * 空态口径：AC 六项全部是真实的 0，且提交数（有给的话）也全为 0，才算「新号还没有数据」。
 * AC 任一为 null 表示这项数据没拿到（不是 0），沿用原规则不进空态；提交字段为 null
 * 表示该口径不可用，不参与空态判定。只有 WA 提交、AC 全 0 的账号必须进数据态。
 */
import { computed } from "vue"
import { useRequest } from "@/shared/composables/useRequest"
import { fetchDashboardMetrics, type DashboardMetrics } from "./api"

const allZero = (metrics: DashboardMetrics): boolean => {
  const acValues = [
    metrics.careerAcSubmits,
    metrics.careerSolvedProblems,
    metrics.todayAcSubmits,
    metrics.year?.current ?? null,
    metrics.month?.current ?? null,
    metrics.week?.current ?? null,
  ]
  if (!acValues.every((value) => value === 0)) return false
  // 旧后端没有 submits：保持原有 AC 空态口径；新后端的缺失提交字段不参与判定。
  if (!metrics.submits) return true
  const submitValues = [
    metrics.submits.career,
    metrics.submits.today,
    metrics.submits.year?.current ?? null,
    metrics.submits.month?.current ?? null,
    metrics.submits.week?.current ?? null,
  ]
  return submitValues.every((value) => value === null || value === 0)
}

export const useDashboard = (userId: () => string | null) => {
  // 首屏默认加载态，避免先闪一下空态
  const {
    data: metrics,
    loading,
    errorText,
    run,
    fail,
  } = useRequest<DashboardMetrics>({
    initialLoading: true,
  })

  const isEmpty = computed(() => {
    if (errorText.value || !metrics.value) return false
    return allZero(metrics.value)
  })

  const load = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      fail("缺少用户标识")
      return
    }
    await run(() => fetchDashboardMetrics(id))
  }

  return { metrics, loading, errorText, isEmpty, load }
}
