/** 首页「我的提交」五态：loading / error / empty / data。 */
import { computed, ref } from "vue"
import type { Submission, SubmissionAvailability } from "@/features/stats"
import { useRequest } from "@/shared/composables/useRequest"
import { fetchRecentSubmissions, RECENT_SUBMISSION_LIMIT, type RecentSubmissions } from "./api"

export const useRecentSubmissions = (limit = RECENT_SUBMISSION_LIMIT) => {
  /** 已经有过一次成功结果（包括空结果）：之后的 loading 只代表后台刷新。 */
  const hasSettled = ref(false)
  const { data, loading, errorText, run } = useRequest<RecentSubmissions>({
    initialLoading: true,
    onSuccess: () => {
      hasSettled.value = true
    },
    onError: () => {
      // 失败后重试仍是首次可用的加载过程，继续显示加载态。
      hasSettled.value = false
    },
  })
  const items = computed<Submission[]>(() => data.value?.items ?? [])
  const availability = computed<SubmissionAvailability | null>(
    () => data.value?.availability ?? null,
  )

  const showInitialLoading = computed(() => loading.value && !hasSettled.value)
  const isEmpty = computed(() => hasSettled.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    await run(() => fetchRecentSubmissions(limit))
  }

  return { items, availability, loading, errorText, hasSettled, showInitialLoading, isEmpty, load }
}
