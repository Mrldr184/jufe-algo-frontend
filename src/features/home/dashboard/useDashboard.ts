/**
 * 首页仪表盘五态：loading / error / empty / data。
 *
 * 空态口径：四个字段**全是真实的 0** 才算「新号还没有数据」。
 * null 是「这项数据没拿到」（统计服务降级/字段缺失），不是 0：任何一项为 null
 * 就进数据态，缺失位由卡片渲染「—」，不把「不可用」说成「你还没刷题」。
 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { fetchDashboardMetrics, type DashboardMetrics } from "./api"

const isZero = (value: number | null): boolean => value === 0

export const useDashboard = (userId: () => string | null) => {
  const metrics = ref<DashboardMetrics | null>(null)
  // 首屏默认加载态，避免先闪一下空态
  const loading = ref(true)
  const errorText = ref("")

  const isEmpty = computed(() => {
    // 不把 loading 算进来：后台刷新期间继续展示旧数据/旧空态，避免数据态与空态闪动
    if (errorText.value || !metrics.value) return false
    return (
      isZero(metrics.value.todaySolved) &&
      isZero(metrics.value.weekSolved) &&
      isZero(metrics.value.careerSolved) &&
      isZero(metrics.value.weekSubmits)
    )
  })

  const load = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      metrics.value = null
      loading.value = false
      errorText.value = "缺少用户标识"
      return
    }
    loading.value = true
    errorText.value = ""
    const result = await fetchDashboardMetrics(id)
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
