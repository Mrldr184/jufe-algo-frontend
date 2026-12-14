/**
 * 平台赛历状态（W3e-05）：区间/平台/phase 过滤 + keyset 游标翻页 + 五态。
 */
import { computed, ref } from "vue"
import {
  fetchContestCalendar,
  type CalendarEntry,
  type CalendarQuery,
  type ContestCalendarPage,
} from "./api"
import { problemMessage } from "@/shared/api/problem"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
  type CursorTrail,
} from "@/shared/utils/cursor"

const cursorOfLink = (link: string | undefined): string | undefined => {
  if (!link) return undefined
  const index = link.indexOf("cursor=")
  return index < 0 ? undefined : link.slice(index + "cursor=".length)
}

/** 默认区间：now-7d .. now+30d（契约缺省值，显式传便于展示） */
export const defaultCalendarRange = (now: Date = new Date()): { from: string; to: string } => ({
  from: new Date(now.getTime() - 7 * 86400000).toISOString(),
  to: new Date(now.getTime() + 30 * 86400000).toISOString(),
})

export const useContestCalendar = () => {
  const range = defaultCalendarRange()
  const query = ref<CalendarQuery>({ limit: 20, from: range.from, to: range.to })
  const rows = ref<CalendarEntry[]>([])
  const page = ref<ContestCalendarPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await fetchContestCalendar({ ...query.value, ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = result.data?.items ?? []
    page.value = result.data
  }

  const refresh = async (): Promise<void> => load(cursorOfLink(trail.value.current))

  const applyQuery = async (next: Partial<CalendarQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    trail.value = trailBack(trail.value)
    await load(cursorOfLink(trail.value.current))
  }

  return {
    query,
    rows,
    page,
    loading,
    errorText,
    hasNext,
    hasPrev,
    depth,
    load,
    refresh,
    applyQuery,
    goNext,
    goPrev,
  }
}
