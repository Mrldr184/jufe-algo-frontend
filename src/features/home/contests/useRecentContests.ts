/** 首页「平台最近比赛」五态：loading / error / empty / data。 */
import { computed, ref } from "vue"
import type { CalendarEntry } from "@/features/contest"
import { useRequest } from "@/shared/composables/useRequest"
import { fetchRecentContests, RECENT_CONTEST_LIMIT } from "./api"

export const useRecentContests = (limit = RECENT_CONTEST_LIMIT) => {
  /** 已经有过一次成功结果（包括空结果）：之后的 loading 只代表后台刷新。 */
  const hasSettled = ref(false)
  const { data, loading, errorText, run } = useRequest<CalendarEntry[]>({
    initialLoading: true,
    onSuccess: () => {
      hasSettled.value = true
    },
    onError: () => {
      // 失败后重试仍是首次可用的加载过程，继续显示加载态。
      hasSettled.value = false
    },
  })
  const items = computed(() => data.value ?? [])

  const showInitialLoading = computed(() => loading.value && !hasSettled.value)
  const isEmpty = computed(() => hasSettled.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    await run(() => fetchRecentContests(limit))
  }

  return { items, loading, errorText, hasSettled, showInitialLoading, isEmpty, load }
}
