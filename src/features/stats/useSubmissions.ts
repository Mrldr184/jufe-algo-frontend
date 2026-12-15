/**
 * 我的提交（P10）：游标分页 + 平台/判题筛选 + 五态。
 *
 * - 契约口径：GET /api/submissions 本人或 staff；游标 opaque base64url，只从 next 链接原样回传；
 * - 力扣没有提交流水：availability.history_available=false 与 excluded_platforms 必须显式提示，
 *   **不能把空 items 伪装成「没有提交」**（《统计怎么算》 / P10）；
 * - 首屏就是加载态（loading 初始 true），避免先闪空态。
 */
import { computed, ref } from "vue"
import {
  fetchSubmissions,
  type Platform,
  type Submission,
  type SubmissionAvailability,
  type SubmissionsPage,
  type SubmissionsQuery,
  type Verdict,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import { hasNextPage, nextCursorOf } from "@/shared/utils/cursor"

export interface UseSubmissionsOptions {
  limit?: number
  platform?: Platform | ""
  verdict?: Verdict | ""
}

const PAGE_SIZE = 20

export const useSubmissions = (options: UseSubmissionsOptions = {}) => {
  const platform = ref<Platform | "">(options.platform ?? "")
  const verdict = ref<Verdict | "">(options.verdict ?? "")
  const limit = Math.min(100, Math.max(1, options.limit ?? PAGE_SIZE))

  const rows = ref<Submission[]>([])
  const page = ref<SubmissionsPage | null>(null)
  const availability = ref<SubmissionAvailability | null>(null)
  const loading = ref(true)
  const loadingMore = ref(false)
  const errorText = ref("")
  const moreError = ref("")
  const forbidden = ref(false)

  const hasMore = computed(() => hasNextPage(page.value))
  const isEmpty = computed(
    () => !loading.value && !errorText.value && !forbidden.value && rows.value.length === 0,
  )
  const historyAvailable = computed(() => availability.value?.history_available !== false)
  const excludedPlatforms = computed(() => availability.value?.excluded_platforms ?? [])

  const queryOf = (cursor?: string): SubmissionsQuery => {
    const query: SubmissionsQuery = { limit }
    if (platform.value) query.platform = platform.value
    if (verdict.value) query.verdict = verdict.value
    if (cursor) query.cursor = cursor
    return query
  }

  const load = async (): Promise<void> => {
    loading.value = true
    errorText.value = ""
    moreError.value = ""
    forbidden.value = false
    const result = await fetchSubmissions(queryOf())
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      availability.value = null
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = result.data?.items ?? []
    page.value = result.data
    availability.value = result.data?.availability ?? null
  }

  const loadMore = async (): Promise<void> => {
    if (loading.value || loadingMore.value || !hasMore.value) return
    const cursor = nextCursorOf(page.value)
    if (!cursor) return
    loadingMore.value = true
    moreError.value = ""
    const result = await fetchSubmissions(queryOf(cursor))
    loadingMore.value = false
    if (result.problem) {
      moreError.value = problemMessage(result.problem)
      return
    }
    const seen = new Set(rows.value.map((row) => row.id))
    const nextRows = result.data?.items ?? []
    rows.value = rows.value.concat(nextRows.filter((row) => !seen.has(row.id)))
    page.value = result.data
    availability.value = result.data?.availability ?? availability.value
  }

  const applyFilters = async (next: {
    platform?: Platform | ""
    verdict?: Verdict | ""
  }): Promise<void> => {
    if (next.platform !== undefined) platform.value = next.platform
    if (next.verdict !== undefined) verdict.value = next.verdict
    await load()
  }

  return {
    platform,
    verdict,
    rows,
    page,
    availability,
    historyAvailable,
    excludedPlatforms,
    loading,
    loadingMore,
    errorText,
    moreError,
    forbidden,
    hasMore,
    isEmpty,
    load,
    refresh: load,
    loadMore,
    applyFilters,
  }
}
