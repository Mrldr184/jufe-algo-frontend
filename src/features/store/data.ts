/**
 * 文创商店展示数据（MVP 种子）。
 *
 * 积分规则与商品为正式产品定义；「我的积分」为示例，兑换入口暂未开放。
 */
import type { MonthlyPointRule, PointBand, StoreReward } from "./types"

/** 示例数据标记：页面据此显示「示例数据」提示条与演示口径。 */
export const IS_DEMO = true

/** 月赛前十名积分（逐名递减）。 */
export const MONTHLY_POINT_RULES: MonthlyPointRule[] = [
  { rank: 1, points: 100 },
  { rank: 2, points: 80 },
  { rank: 3, points: 65 },
  { rank: 4, points: 50 },
  { rank: 5, points: 40 },
  { rank: 6, points: 32 },
  { rank: 7, points: 25 },
  { rank: 8, points: 20 },
  { rank: 9, points: 15 },
  { rank: 10, points: 10 },
]

/** 11~50 名按分段给分。 */
export const POINT_BANDS: PointBand[] = [
  { label: "11–20 名", points: 8 },
  { label: "21–30 名", points: 6 },
  { label: "31–40 名", points: 4 },
  { label: "41–50 名", points: 2 },
]

/** 文创商品（按兑换积分从低到高排列；帆布袋最贵，笔记本次之）。 */
export const STORE_REWARDS: StoreReward[] = [
  {
    id: "sticker",
    name: "枫叶贴纸",
    description: "PVC 防水贴纸，一套四张",
    cost: 30,
    image: "/store/sticker.webp",
  },
  {
    id: "keychain",
    name: "亚克力钥匙扣",
    description: "透明亚克力，枫树异形切边",
    cost: 80,
    image: "/store/keychain.webp",
  },
  {
    id: "badge",
    name: "金属珐琅徽章",
    description: "镀金珐琅，收藏款",
    cost: 140,
    image: "/store/badge.webp",
  },
  {
    id: "notebook",
    name: "帆布笔记本",
    description: "A5 布面硬壳，丝带书签",
    cost: 220,
    image: "/store/notebook.webp",
  },
  {
    id: "tote",
    name: "帆布袋",
    description: "加厚帆布手提袋",
    cost: 320,
    image: "/store/tote.webp",
  },
]

/** 示例积分（接入后端后替换）。 */
export const DEMO_POINTS = 380

/** 商店封面图（public 路径）。 */
export const STORE_COVER = "/store/cover.webp"
