/** 文创商店展示纯函数。 */
import type { StoreReward } from "./types"

/** 积分格式化：千分位，非法值按 0。 */
export const formatPoints = (points: number): string => {
  const safe = Number.isFinite(points) ? Math.max(0, Math.round(points)) : 0
  return safe.toLocaleString("zh-CN")
}

/** 当前积分能否兑换该商品。 */
export const canRedeem = (points: number, reward: Pick<StoreReward, "cost">): boolean =>
  Number.isFinite(points) && points >= reward.cost

/** 距离兑换还差多少积分（已足够返回 0）。 */
export const missingPoints = (points: number, reward: Pick<StoreReward, "cost">): number => {
  const safe = Number.isFinite(points) ? points : 0
  return Math.max(0, reward.cost - safe)
}
