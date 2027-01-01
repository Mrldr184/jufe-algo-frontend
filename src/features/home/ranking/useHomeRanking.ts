/** 首页排行榜窗口五态：loading / error / empty / data + 后台刷新保留旧行。 */
import { computed, ref } from "vue"
import { useRequest } from "@/shared/composables/useRequest"
import { fetchHomeRanking, type HomeRankingRow } from "./api"

export const useHomeRanking = () => {
  /** 已经有过一次成功结果（包括空结果）：之后的 loading 只代表后台刷新。 */
  const hasSettled = ref(false)
  const { data, loading, errorText, run } = useRequest<HomeRankingRow[]>({
    initialLoading: true,
    onSuccess: () => {
      hasSettled.value = true
    },
    onError: () => {
      // 失败后重试仍是首次可用的加载过程，继续显示加载态。
      hasSettled.value = false
    },
  })
  const rows = computed(() => data.value ?? [])

  const showInitialLoading = computed(() => loading.value && !hasSettled.value)
  const isEmpty = computed(() => hasSettled.value && !errorText.value && rows.value.length === 0)

  const load = async (): Promise<void> => {
    await run(() => fetchHomeRanking())
  }

  return { rows, loading, errorText, hasSettled, showInitialLoading, isEmpty, load }
}
