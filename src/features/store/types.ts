/**
 * 文创商店领域模型（展示层）。
 *
 * 本期 MVP 商品与积分规则为静态配置；我的积分为示例值。
 * 接入后端后由 api.ts 提供真实积分与订单，页面结构不变。
 */

export interface StoreReward {
  id: string
  name: string
  description: string
  /** 兑换所需积分 */
  cost: number
  /** public 下的商品图路径 */
  image: string
}

/** 月赛名次 → 获得积分（前十名逐名给分）。 */
export interface MonthlyPointRule {
  rank: number
  points: number
}

/** 11~50 名的分段积分。 */
export interface PointBand {
  label: string
  points: number
}
