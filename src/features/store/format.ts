/** 文创商店展示纯函数。 */
/** 积分格式化：千分位，非法值按 0。 */
export const formatPoints = (points: number): string => {
  const safe = Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0
  return safe.toLocaleString("zh-CN")
}
