/**
 * 操作日志列表状态（W5 ADM/OPS）：多条件筛选 + 游标分页 + 五态。
 *
 * - 筛选条件全部可选、可组合（AND）：actor_id / action / target_type / target_id / from / to；
 * - 分页是 keyset 游标（不返回 total），下一页游标从 next 链接原样取用；
 * - 403 时把 forbidden 置位，页面按「无权限」五态呈现（隐藏入口不等于权限）。
 */
import { computed, ref } from "vue"
import {
  listOperationLogs,
  type OperationLog,
  type OperationLogsPage,
  type OperationLogsQuery,
} from "./api"
import { toRfc3339 } from "./format"
import { problemMessage } from "@/shared/api/problem"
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

/** 筛选栏的原始值（from/to 是 datetime-local 输入值，提交时才转 RFC 3339） */
export interface OperationLogFilters {
  actorId: string
  action: string
  targetType: string
  from: string
  to: string
}

/** 空筛选（页面「重置」用） */
export const emptyOperationLogFilters = (): OperationLogFilters => ({
  actorId: "",
  action: "",
  targetType: "",
  from: "",
  to: "",
})

/** 原始筛选值 → 契约 query（空字符串不拼进 URL） */
const buildQuery = (filters: OperationLogFilters): OperationLogsQuery => {
  const query: OperationLogsQuery = { limit: 20 }
  const actorId = filters.actorId.trim()
  if (actorId) query.actor_id = actorId
  const action = filters.action.trim()
  if (action) query.action = action
  const targetType = filters.targetType.trim()
  if (targetType) query.target_type = targetType
  const from = toRfc3339(filters.from)
  if (from) query.from = from
  const to = toRfc3339(filters.to)
  if (to) query.to = to
  return query
}

/** 后端 [from, to) 要求 from < to；前端先拦，避免打一次注定 400 的请求 */
const rangeErrorOf = (filters: OperationLogFilters): string => {
  const from = toRfc3339(filters.from)
  const to = toRfc3339(filters.to)
  if (!from || !to) return ""
  return new Date(from).getTime() >= new Date(to).getTime()
    ? "起始时间必须早于结束时间（结束时间不含）"
    : ""
}

export const useOperationLogs = () => {
  const query = ref<OperationLogsQuery>({ limit: 20 })
  const rows = ref<OperationLog[]>([])
  const page = ref<OperationLogsPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")
  const filterError = ref("")
  const forbidden = ref(false)

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const result = await listOperationLogs({
      ...query.value,
      ...(cursor ? { cursor } : {}),
    })
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      if (result.problem.status === 403) forbidden.value = true
      errorText.value = problemMessage(result.problem)
      return
    }
    forbidden.value = false
    rows.value = (result.data?.items ?? []) as OperationLog[]
    page.value = result.data
  }

  /** 首次加载 / 刷新当前页 */
  const refresh = async (): Promise<void> => {
    await load(cursorFromLink(trail.value.current))
  }

  /** 应用筛选：换条件回到第一页（from >= to 时就地拦下，不发请求） */
  const applyFilters = async (next: OperationLogFilters): Promise<void> => {
    filterError.value = rangeErrorOf(next)
    if (filterError.value) return
    query.value = buildQuery(next)
    trail.value = trailReset()
    await load()
  }

  /** 重置为空筛选并回到第一页 */
  const resetFilters = async (): Promise<void> => {
    filterError.value = ""
    query.value = buildQuery(emptyOperationLogFilters())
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
    await load(cursorFromLink(trail.value.current))
  }

  return {
    query,
    rows,
    page,
    loading,
    errorText,
    filterError,
    forbidden,
    hasNext,
    hasPrev,
    depth,
    load,
    refresh,
    applyFilters,
    resetFilters,
    goNext,
    goPrev,
  }
}
