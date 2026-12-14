/**
 * 比赛列表 + 站内榜状态（W3e-05）：keyset 游标翻页 + 五态。
 */
import { computed, ref } from "vue"
import {
  fetchContestMatrix,
  fetchContests,
  type Contest,
  type ContestMatrix,
  type ContestsPage,
  type ContestsQuery,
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

export const useContests = () => {
  const query = ref<ContestsQuery>({ limit: 20 })
  const rows = ref<Contest[]>([])
  const page = ref<ContestsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await fetchContests({ ...query.value, ...(cursor ? { cursor } : {}) })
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

  const applyQuery = async (next: Partial<ContestsQuery>): Promise<void> => {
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

  /** 站内榜（官方名次可能不可得：official_rank 为 null） */
  const loadMatrix = async (
    id: string,
  ): Promise<{ matrix: ContestMatrix | null; error: string }> => {
    const result = await fetchContestMatrix(id)
    if (result.problem) return { matrix: null, error: problemMessage(result.problem) }
    return { matrix: result.data, error: "" }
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
    loadMatrix,
  }
}
