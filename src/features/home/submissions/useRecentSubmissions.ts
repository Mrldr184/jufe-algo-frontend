/** 首页「我的提交」五态：loading / error / empty / data。 */
import { computed, ref } from "vue"
import { problemMessage } from "@/shared/api/problem"
import type { Submission, SubmissionAvailability } from "@/features/stats"
import { fetchRecentSubmissions, RECENT_SUBMISSION_LIMIT } from "./api"

export const useRecentSubmissions = (limit = RECENT_SUBMISSION_LIMIT) => {
  const items = ref<Submission[]>([])
  const availability = ref<SubmissionAvailability | null>(null)
  const loading = ref(true)
  const errorText = ref("")
  /** 已经有过一次成功结果（包括空结果）：之后的 loading 只代表后台刷新。 */
  const hasSettled = ref(false)

  const showInitialLoading = computed(() => loading.value && !hasSettled.value)
  const isEmpty = computed(() => hasSettled.value && !errorText.value && items.value.length === 0)

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await fetchRecentSubmissions(limit)
    loading.value = false
    if (result.problem) {
      items.value = []
      availability.value = null
      // 失败后重试仍是首次可用的加载过程，继续显示加载态。
      hasSettled.value = false
      errorText.value = problemMessage(result.problem)
      return
    }
    items.value = result.data?.items ?? []
    availability.value = result.data?.availability ?? null
    hasSettled.value = true
  }

  return { items, availability, loading, errorText, hasSettled, showInitialLoading, isEmpty, load }
}
