/**
 * 通用分页纯函数（BIZ-15）。
 *
 * 背景：后端 group.ListReply 只有 `list`/`total`（int64 可能序列化为字符串），没有 totalPage；
 * 且请求只认 `page`/`size`（不是 pageNum/pageSize）。前端取全量时必须按“本页条数 < pageSize 即最后一页”循环，
 * 不能依赖 totalPage 字段。
 */

/** 单页请求上限（后端 group/list 的 size 上限为 100） */
export const MAX_PAGE_SIZE = 100

/** 取全量时的最大翻页次数，防止后端异常时死循环 */
export const MAX_PAGE_FETCH = 50

/** 归一化页大小：非有限数/≤0 用 fallback，超上限按上限处理 */
export const normalizePageSize = (value: unknown, fallback = 20, max = MAX_PAGE_SIZE): number => {
  const parsed = Math.floor(Number(value))
  const fallbackValue = Math.floor(Number(fallback))
  const safeFallback =
    Number.isFinite(fallbackValue) && fallbackValue > 0 ? Math.min(fallbackValue, max) : 1
  if (!Number.isFinite(parsed) || parsed <= 0) return safeFallback
  return Math.min(parsed, max)
}

/** 本页条数不足 pageSize 即视为最后一页（后端无 totalPage 时的唯一可靠判据） */
export const isLastPage = (receivedCount: number, pageSize: number): boolean => {
  const count = Math.floor(Number(receivedCount))
  const size = Math.floor(Number(pageSize))
  if (!Number.isFinite(count) || !Number.isFinite(size) || size <= 0) return true
  return count < size
}

/** 由 total 计算总页数（兼容后端 int64 序列化为字符串） */
export const totalPagesOf = (total: unknown, pageSize: number): number => {
  const parsed = Math.floor(Number(total))
  const size = normalizePageSize(pageSize, 20)
  if (!Number.isFinite(parsed) || parsed <= 0) return 0
  return Math.ceil(parsed / size)
}

const defaultKeyOf = (item: unknown): number | string => {
  const record = item as Record<string, unknown> | null
  if (record && typeof record === "object") {
    const id = record.id ?? record.userId ?? record.key
    if (id !== undefined && id !== null) return String(id)
  }
  return JSON.stringify(item)
}

/** 合并多页数据并按 key 去重（保持首次出现顺序），用于“循环取页直到不足一页”后聚合全量 */
export const mergePageItems = <T>(
  pages: ReadonlyArray<ReadonlyArray<T>>,
  keyOf: (item: T) => number | string = defaultKeyOf as (item: T) => number | string,
): T[] => {
  const merged: T[] = []
  const seen = new Set<string>()
  pages.forEach((page) => {
    page.forEach((item) => {
      const key = String(keyOf(item))
      if (seen.has(key)) return
      seen.add(key)
      merged.push(item)
    })
  })
  return merged
}
