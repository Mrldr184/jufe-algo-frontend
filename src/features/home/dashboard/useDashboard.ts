/**
 * 首页六项统计五态：loading / error / empty / data + 后台刷新保留旧数据。
 *
 * 空态口径：六项全部是真实的 0 才算「新号还没有数据」。
 * 任一为 null 表示这项数据没拿到（不是 0），进数据态并用「—」占位。
 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { fetchDashboardMetrics, type DashboardMetrics } from "./api"

const allZero = (metrics: DashboardMetrics): boolean => {
  const values = [
    metrics.careerAcSubmits,
    metrics.careerSolvedProblems,
    metrics.todayAcSubmits,
    metrics.year?.acSubmits ?? null,
    metrics.month?.acSubmits ?? null,
    metrics.week?.acSubmits ?? null,
  ]
  return values.every((value) => value === 0)
}

export const useDashboard = (userId: () => string | null) => {
  const metrics = ref<DashboardMetrics | null>(null)
  // 首屏默认加载态，避免先闪一下空态
  const loading = ref(true)
  const errorText = ref("")
  let requestSeq = 0

  const isEmpty = computed(() => {
    if (errorText.value || !metrics.value) return false
    return allZero(metrics.value)
  })

  const load = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      requestSeq += 1
      metrics.value = null
      loading.value = false
      errorText.value = "缺少用户标识"
      return
    }
    const seq = ++requestSeq
    loading.value = true
    errorText.value = ""
    const result = await fetchDashboardMetrics(id)
    if (seq !== requestSeq) return
    loading.value = false
    if (result.problem) {
      metrics.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    metrics.value = result.data
  }

  return { metrics, loading, errorText, isEmpty, load }
}
