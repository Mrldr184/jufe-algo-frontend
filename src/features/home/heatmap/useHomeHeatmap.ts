/**
 * 首页年度热力图状态：年份 / 模式切换 + 五态 + 请求序号。
 *
 * 换年份 / 换模式时保留旧图到新响应到达（根节点 aria-busy），晚到的旧响应按序号丢弃；
 * 失败清空数据给错误态与重试，首屏无数据时才显示加载态。
 */
import { ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import type { Heatmap, HeatmapMode } from "@/features/stats"
import { DEFAULT_HEATMAP_MODE, fetchYearHeatmap, heatmapYears } from "./api"

export const useHomeHeatmap = (userId: () => string | null, now?: Date) => {
  const years = heatmapYears(now)
  const year = ref<number>(years[0])
  const mode = ref<HeatmapMode>(DEFAULT_HEATMAP_MODE)
  const heatmap = ref<Heatmap | null>(null)
  // 首屏默认加载态，避免先闪空态
  const loading = ref(true)
  const errorText = ref("")
  let requestSeq = 0

  const load = async (): Promise<void> => {
    const id = userId()
    if (!id) {
      requestSeq += 1
      heatmap.value = null
      loading.value = false
      errorText.value = "缺少用户标识"
      return
    }
    const seq = ++requestSeq
    loading.value = true
    errorText.value = ""
    const result = await fetchYearHeatmap(id, { year: year.value, mode: mode.value })
    if (seq !== requestSeq) return
    loading.value = false
    if (result.problem) {
      heatmap.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    heatmap.value = result.data
  }

  const setMode = (next: HeatmapMode): void => {
    if (next === mode.value) return
    mode.value = next
    void load()
  }

  const setYear = (next: number): void => {
    if (next === year.value) return
    year.value = next
    void load()
  }

  return { years, year, mode, heatmap, loading, errorText, load, setMode, setYear }
}
