/**
 * 游标分页工具（00 §5.1 #5/#6、ADR-012）。
 *
 * 契约规定：游标是不透明字符串，下一页从响应 next 链接「原样取用」，
 * **客户端不得解码或自行构造**。所以这里只做一件事：把 next/prev 链接里
 * `cursor=` 后面那段字符串原样切出来（不做 decodeURIComponent，避免二次解码）。
 */

/** 从页对象链接（如 /api/users?limit=20&cursor=abc）里原样取出 cursor 值；没有则 undefined */
export const cursorFromLink = (link: unknown): string | undefined => {
  if (typeof link !== "string" || !link) return undefined
  const queryIndex = link.indexOf("?")
  if (queryIndex < 0) return undefined
  const query = link.slice(queryIndex + 1)
  for (const pair of query.split("&")) {
    if (!pair.startsWith("cursor=")) continue
    const raw = pair.slice("cursor=".length)
    return raw || undefined
  }
  return undefined
}

/** 下一页游标（末页为 undefined） */
export const nextCursorOf = (
  page: { next?: string | null } | null | undefined,
): string | undefined => cursorFromLink(page?.next)

/** 是否有下一页（next 为 null 表示末页） */
export const hasNextPage = (page: { next?: string | null } | null | undefined): boolean =>
  typeof page?.next === "string" && page.next.length > 0

/**
 * 是否有上一页（只看服务端 prev；prev 为 null 表示第一页）。
 *
 * 除排行榜外的分页接口只回 next、不回 prev，所以列表页的可用性判断必须再 OR 上
 * trailHasPrev，否则「上一页」永远是禁用的。
 */
export const hasPrevPage = (page: { prev?: string | null } | null | undefined): boolean =>
  typeof page?.prev === "string" && page.prev.length > 0

/**
 * 游标分页的前进/后退栈（不解析游标内容，只保存原始链接）：
 * - push 下一页链接
 * - back 回到上一页
 * 页面只持有 `current`（当前页链接）与历史栈。
 */
export interface CursorTrail {
  /** 已走过的链接（不含当前页）；返回上一页时从这里弹 */
  history: string[]
  /** 当前页链接（第一页为 undefined） */
  current?: string
}

export const emptyTrail = (): CursorTrail => ({ history: [] })

/** 前进到下一页链接 */
export const trailForward = (trail: CursorTrail, next: string): CursorTrail => ({
  history: [...trail.history, trail.current ?? ""],
  current: next,
})

/** 退回上一页；已在第一页时原样返回 */
export const trailBack = (trail: CursorTrail): CursorTrail => {
  if (!trail.history.length) return trail
  const history = trail.history.slice(0, -1)
  const previous = trail.history[trail.history.length - 1]
  return { history, current: previous || undefined }
}

/** 后退栈里还有上一页：翻过至少一次就为真（第一页为假） */
export const trailHasPrev = (trail: CursorTrail | null | undefined): boolean =>
  (trail?.history.length ?? 0) > 0

/** 重置到第一页（换筛选条件时用） */
export const trailReset = (): CursorTrail => emptyTrail()

/** 当前页序号（第一页为 1），用于展示「第 N 页」 */
export const trailDepth = (trail: CursorTrail): number => trail.history.length + 1
