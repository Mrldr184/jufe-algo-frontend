/**
 * 操作日志列表状态（W5 ADM/OPS）：多条件筛选 + 游标分页 + 五态。
 *
 * - 筛选条件全部可选、可组合（AND）：actor（姓名/用户名）/ actor_id / action / target_type / from / to；
 * - 分页是 keyset 游标（不返回 total），下一页游标从 next 链接原样取用；
 * - 403 时把 forbidden 置位，页面按「无权限」五态呈现（隐藏入口不等于权限）。
 */
import { ref } from "vue"
import { listOperationLogs, type OperationLogsQuery } from "./api"
import { toRfc3339 } from "./format"
import { useCursorList } from "@/shared/composables/useCursorList"

/** 筛选栏的原始值（from/to 是 datetime-local 输入值，提交时才转 RFC 3339） */
export interface OperationLogFilters {
  /** 操作者姓名或用户名（后端 actor 关键词过滤） */
  actor: string
  /** 旧的 actor_id 精确过滤，保留给兼容调用方；与 actor 同时给出取交集 */
  actorId: string
  action: string
  targetType: string
  from: string
  to: string
}

/** 空筛选（页面「重置」用） */
export const emptyOperationLogFilters = (): OperationLogFilters => ({
  actor: "",
  actorId: "",
  action: "",
  targetType: "",
  from: "",
  to: "",
})

/** 原始筛选值 → 契约 query（空字符串不拼进 URL） */
const buildQuery = (filters: OperationLogFilters): OperationLogsQuery => {
  const query: OperationLogsQuery = { limit: 20 }
  const actor = filters.actor.trim()
  if (actor) query.actor = actor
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
  const filterError = ref("")

  const list = useCursorList({
    fetchPage: (cursor) => listOperationLogs({ ...query.value, ...(cursor ? { cursor } : {}) }),
  })

  /** 应用筛选：换条件回到第一页（from >= to 时就地拦下，不发请求） */
  const applyFilters = async (next: OperationLogFilters): Promise<void> => {
    filterError.value = rangeErrorOf(next)
    if (filterError.value) return
    query.value = buildQuery(next)
    await list.reload()
  }

  /** 重置为空筛选并回到第一页 */
  const resetFilters = async (): Promise<void> => {
    filterError.value = ""
    query.value = buildQuery(emptyOperationLogFilters())
    await list.reload()
  }

  return {
    query,
    filterError,
    ...list,
    applyFilters,
    resetFilters,
  }
}
