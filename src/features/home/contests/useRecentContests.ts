/** 首页「平台最近比赛」五态：loading / error / empty / data。 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import type { CalendarEntry } from "@/features/contest"
import { fetchRecentContests, RECENT_CONTEST_LIMIT } from "./api"

export const useRecentContests = (limit = RECENT_CONTEST_LIMIT) => {
  const items = ref<CalendarEntry[]>([])
  const loading = ref(true)
  const errorText = ref("")
  /** 已经有过一次成功结果（包括空结果）：之后的 loading 只代表后台刷新。 */
  const hasSettled = ref(false)

  const showInitialLoading = computed(() => loading.value && !hasSettled.value)
  const isEmpty = computed(() => hasSettled.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await fetchRecentContests(limit)
    loading.value = false
    if (result.problem) {
      items.value = []
      // 失败后重试仍是首次可用的加载过程，继续显示加载态。
      hasSettled.value = false
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = result.data ?? []
    hasSettled.value = true
  }

  return { items, loading, errorText, hasSettled, showInitialLoading, isEmpty, load }
}
