/**
 * 名单导入日志状态：kind/status 过滤 + 游标分页 + 五态（含 403 无权限）。
 *
 * 游标不解析：next/prev 链接原样进 trail，取 cursor= 时复用 shared/utils/cursor.ts。
 */
import { computed, ref } from "vue"
import {
  listRosterImports,
  type RosterImport,
  type RosterImportsPage,
  type RosterQuery,
} from "./api"
import {
  cursorFromLink,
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
import { problemMessage, type Problem } from "@/shared/api/problem"

/** 403 PERMISSION_DENIED 才是无权限；CSRF_FAILED 也是 403，但要提示刷新而不是整页拒绝 */
const isPermissionDenied = (problem: Problem): boolean =>
  problem.status === 403 && problem.code !== "CSRF_FAILED"

export const useRosterImports = (initial?: Partial<RosterQuery>) => {
  const query = ref<RosterQuery>({ limit: 20, ...initial })
  const rows = ref<RosterImport[]>([])
  const page = ref<RosterImportsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const forbidden = ref(false)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    forbidden.value = false
    const result = await listRosterImports({ ...query.value, ...(cursor ? { cursor } : {}) })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (isPermissionDenied(result.problem)) {
        forbidden.value = true
        return
      }
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = (result.data?.items ?? []) as RosterImport[]
    page.value = result.data ?? null
  }

  const refresh = async (): Promise<void> => {
    await load(cursorFromLink(trail.value.current))
  }

  /** 换筛选：重置到第 1 页（上传成功后也用它回到最新一条日志） */
  const applyQuery = async (next: Partial<RosterQuery>): Promise<void> => {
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
    const previous = trailBack(trail.value)
    trail.value = previous
    await load(cursorFromLink(previous.current))
  }

  return {
    query,
    rows,
    page,
    loading,
    errorText,
    forbidden,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyQuery,
    goNext,
    goPrev,
  }
}
