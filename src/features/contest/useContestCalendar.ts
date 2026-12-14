/**
 * 平台赛历状态（W3e-05）：区间/平台/phase 过滤 + keyset 游标翻页 + 五态。
 */
import { ref } from "vue"
import { fetchContestCalendar, type CalendarQuery } from "./api"
import { useCursorList } from "@/shared/composables/useCursorList"

/** 默认区间：now-7d .. now+30d（契约缺省值，显式传便于展示） */
export const defaultCalendarRange = (now: Date = new Date()): { from: string; to: string } => ({
  from: new Date(now.getTime() - 7 * 86400000).toISOString(),
  to: new Date(now.getTime() + 30 * 86400000).toISOString(),
})

export const useContestCalendar = () => {
  const range = defaultCalendarRange()
  const query = ref<CalendarQuery>({ limit: 20, from: range.from, to: range.to })
  const list = useCursorList({
    fetchPage: (cursor) => fetchContestCalendar({ ...query.value, ...(cursor ? { cursor } : {}) }),
  })

  const applyQuery = async (next: Partial<CalendarQuery>): Promise<void> => {
    query.value = { ...query.value, ...next }
    await list.reload()
  }

  return { query, ...list, applyQuery }
}
