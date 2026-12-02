/**
 * 排行榜分页按钮窗口（最多展示 3 个页码）。
 * totalPage 非法/非正数时返回空数组，避免渲染 NaN 页或越界页码。
 */
export const buildPageWindow = (currentPage: number, totalPage: number): number[] => {
  const total = Math.floor(Number(totalPage))
  if (!Number.isFinite(total) || total <= 0) return []
  if (total <= 3) return Array.from({ length: total }, (_, index) => index + 1)

  const current = Math.floor(Number(currentPage))
  const page = Number.isFinite(current) && current >= 1 ? Math.min(current, total) : 1
  if (page <= 1) return [1, 2, 3]
  if (page >= total - 1) return [total - 2, total - 1, total]
  return [page - 1, page, page + 1]
}
