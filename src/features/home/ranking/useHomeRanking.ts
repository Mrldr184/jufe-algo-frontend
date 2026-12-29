/** 首页排行榜窗口五态：loading / error / empty / data + 后台刷新保留旧行。 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { fetchHomeRanking, type HomeRankingRow } from "./api"

export const useHomeRanking = () => {
  const rows = ref<HomeRankingRow[]>([])
  const loading = ref(true)
  const errorText = ref("")
  /** 已经有过一次成功结果（包括空结果）：之后的 loading 只代表后台刷新。 */
  const hasSettled = ref(false)
  let requestSeq = 0

  const showInitialLoading = computed(() => loading.value && !hasSettled.value)
  const isEmpty = computed(() => hasSettled.value && !errorText.value && rows.value.length === 0)

  const load = async (): Promise<void> => {
    const seq = ++requestSeq
    loading.value = true
    errorText.value = ""
    const result = await fetchHomeRanking()
    if (seq !== requestSeq) return
    loading.value = false
    if (result.problem) {
      rows.value = []
      // 失败后重试仍是首次可用的加载过程，继续显示加载态。
      hasSettled.value = false
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = result.data ?? []
    hasSettled.value = true
  }

  return { rows, loading, errorText, hasSettled, showInitialLoading, isEmpty, load }
}
