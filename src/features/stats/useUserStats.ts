/**
 * 个人统计块的数据编排：三数（已解决题数 / AC 次数 / 提交次数）、热力图、平台维度。
 *
 * 三块独立请求（任一失败不拖垮其它块），都带五态；数据全部来自 OJD 接口，
 * 前端不做任何二次口径计算（《统计怎么算》 末：无前端二次口径）。
 */
import { ref } from "vue"
import {
  fetchUserHeatmap,
  fetchUserPlatformStats,
  fetchUserStatistics,
  type Heatmap,
  type HeatmapMode,
  type PlatformStatisticsList,
  type UserStatistics,
} from "./api"
import { problemMessage } from "@/shared/api/problem"

/** 生成近 N 天（Asia/Shanghai）的 YYYY-MM-DD 区间，用于热力图 from/to */
export const defaultHeatmapRange = (
  days = 365,
  now: Date = new Date(),
): { from: string; to: string } => {
  // 用 UTC+8 固定偏移算出本地日期，不依赖浏览器时区
  const shanghai = (date: Date): string => {
    const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000)
    const y = shifted.getUTCFullYear()
    const m = String(shifted.getUTCMonth() + 1).padStart(2, "0")
    const d = String(shifted.getUTCDate()).padStart(2, "0")
    return y + "-" + m + "-" + d
  }
  const from = new Date(now.getTime() - (days - 1) * 24 * 60 * 60 * 1000)
  return { from: shanghai(from), to: shanghai(now) }
}

export const useUserStats = (userId: () => string | null) => {
  const statistics = ref<UserStatistics | null>(null)
  const statisticsLoading = ref(false)
  const statisticsError = ref("")

  const platforms = ref<PlatformStatisticsList | null>(null)
  const platformsLoading = ref(false)
  const platformsError = ref("")

  const heatmap = ref<Heatmap | null>(null)
  const heatmapLoading = ref(false)
  const heatmapError = ref("")
  const heatmapMode = ref<HeatmapMode>("SUBMIT")
  // 快速切换提交 / AC 时可能有多个请求在途：只认最后一次，晚到的旧响应直接丢弃
  let heatmapRequestSeq = 0

  const loadStatistics = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      statisticsError.value = "缺少用户标识"
      return
    }
    statisticsLoading.value = true
    statisticsError.value = ""
    const result = await fetchUserStatistics(id)
    statisticsLoading.value = false
    if (result.problem) {
      statistics.value = null
      statisticsError.value = problemMessage(result.problem)
      return
    }
    statistics.value = result.data
  }

  const loadPlatforms = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      platformsError.value = "缺少用户标识"
      return
    }
    platformsLoading.value = true
    platformsError.value = ""
    const result = await fetchUserPlatformStats(id)
    platformsLoading.value = false
    if (result.problem) {
      platforms.value = null
      platformsError.value = problemMessage(result.problem)
      return
    }
    platforms.value = result.data
  }

  const loadHeatmap = async (mode: HeatmapMode = heatmapMode.value): Promise<void> => {
    const id = userId()
    if (!id) {
      heatmapRequestSeq += 1
      heatmapLoading.value = false
      heatmapError.value = "缺少用户标识"
      return
    }
    const seq = ++heatmapRequestSeq
    heatmapMode.value = mode
    heatmapLoading.value = true
    heatmapError.value = ""
    const result = await fetchUserHeatmap(id, { ...defaultHeatmapRange(), mode })
    if (seq !== heatmapRequestSeq) return
    heatmapLoading.value = false
    if (result.problem) {
      heatmap.value = null
      heatmapError.value = problemMessage(result.problem)
      return
    }
    heatmap.value = result.data
  }

  const loadAll = async (): Promise<void> => {
    await Promise.all([loadStatistics(), loadPlatforms(), loadHeatmap()])
  }

  return {
    statistics,
    statisticsLoading,
    statisticsError,
    platforms,
    platformsLoading,
    platformsError,
    heatmap,
    heatmapLoading,
    heatmapError,
    heatmapMode,
    loadStatistics,
    loadPlatforms,
    loadHeatmap,
    loadAll,
  }
}
