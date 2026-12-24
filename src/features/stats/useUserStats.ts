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
  // 快速切换提交 / AC 或切换用户时可能有多个请求在途：只认最后一次，晚到的旧响应直接丢弃
  let statisticsRequestSeq = 0
  let platformsRequestSeq = 0
  let heatmapRequestSeq = 0

  const loadStatistics = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      statisticsRequestSeq += 1
      statisticsLoading.value = false
      statisticsError.value = "缺少用户标识"
      return
    }
    const seq = ++statisticsRequestSeq
    statisticsLoading.value = true
    statisticsError.value = ""
    const result = await fetchUserStatistics(id)
    if (seq !== statisticsRequestSeq) return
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
      platformsRequestSeq += 1
      platformsLoading.value = false
      platformsError.value = "缺少用户标识"
      return
    }
    const seq = ++platformsRequestSeq
    platformsLoading.value = true
    platformsError.value = ""
    const result = await fetchUserPlatformStats(id)
    if (seq !== platformsRequestSeq) return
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

  /** 切换用户时丢弃在途响应并清空旧实体，避免旧统计数据挂到新用户身份下。 */
  const resetUserStats = (): void => {
    statisticsRequestSeq += 1
    platformsRequestSeq += 1
    heatmapRequestSeq += 1
    statistics.value = null
    statisticsLoading.value = false
    statisticsError.value = ""
    platforms.value = null
    platformsLoading.value = false
    platformsError.value = ""
    heatmap.value = null
    heatmapLoading.value = false
    heatmapError.value = ""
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
    resetUserStats,
  }
}
