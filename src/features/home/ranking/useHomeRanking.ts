/** 首页排行榜窗口五态：loading / error / empty / data + 后台刷新保留旧行。 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import { fetchHomeRanking, type HomeRankingRow } from "./api"

export const useHomeRanking = () => {
  const rows = ref<HomeRankingRow[]>([])
  const loading = ref(true)
  const errorText = ref("")
  let requestSeq = 0

  const isEmpty = computed(() => !loading.value && !errorText.value && rows.value.length === 0)

  const load = async (): Promise<void> => {
    const seq = ++requestSeq
    loading.value = true
    errorText.value = ""
    const result = await fetchHomeRanking()
    if (seq !== requestSeq) return
    loading.value = false
    if (result.problem) {
      rows.value = []
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = result.data ?? []
  }

  return { rows, loading, errorText, isEmpty, load }
}
