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
import { useRequest } from "@/shared/composables/useRequest"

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
  const statisticsReq = useRequest<UserStatistics>()
  const {
    data: statistics,
    loading: statisticsLoading,
    errorText: statisticsError,
    run: runStatistics,
    reset: resetStatistics,
    fail: failStatistics,
  } = statisticsReq

  const platformsReq = useRequest<PlatformStatisticsList>()
  const {
    data: platforms,
    loading: platformsLoading,
    errorText: platformsError,
    run: runPlatforms,
    reset: resetPlatforms,
    fail: failPlatforms,
  } = platformsReq

  const heatmapMode = ref<HeatmapMode>("SUBMIT")
  const heatmapReq = useRequest<Heatmap>()
  const {
    data: heatmap,
    loading: heatmapLoading,
    errorText: heatmapError,
    run: runHeatmap,
    reset: resetHeatmap,
    fail: failHeatmap,
  } = heatmapReq

  const loadStatistics = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      failStatistics("缺少用户标识", true)
      return
    }
    await runStatistics(() => fetchUserStatistics(id))
  }

  const loadPlatforms = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      failPlatforms("缺少用户标识", true)
      return
    }
    await runPlatforms(() => fetchUserPlatformStats(id))
  }

  const loadHeatmap = async (mode: HeatmapMode = heatmapMode.value): Promise<void> => {
    const id = userId()
    if (!id) {
      failHeatmap("缺少用户标识", true)
      return
    }
    heatmapMode.value = mode
    await runHeatmap(() => fetchUserHeatmap(id, { ...defaultHeatmapRange(), mode }))
  }

  const loadAll = async (): Promise<void> => {
    await Promise.all([loadStatistics(), loadPlatforms(), loadHeatmap()])
  }

  /** 切换用户时丢弃在途响应并清空旧实体，避免旧统计数据挂到新用户身份下。 */
  const resetUserStats = (): void => {
    resetStatistics()
    resetPlatforms()
    resetHeatmap()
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
