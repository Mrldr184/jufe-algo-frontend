/**
 * 成就墙视图模型与筛选排序（纯函数）。
 *
 * 组合规则（对照后端《成就规则目录》 与当前响应实现）：
 * - 公开项：展示前端 META 的名称/描述/分类/稀有度；进度只认后端可信值。
 * - 隐藏未解锁：只给通用锁卡，绝不透出 key/名称/条件/分类/稀有度/进度/时间。
 * - 隐藏已解锁：无前端 META，用后端 title/description，分类与稀有度置空。
 */
import type { AchievementItem, AchievementsResponse } from "./api"
import {
  PUBLIC_META_BY_KEY,
  type AchievementCategory,
  type AchievementMeta,
  type AchievementRarity,
} from "./achievementsMeta"

export interface WallAchievement {
  /** 稳定标识：公开项用后端 key；隐藏未解锁用目录位次占位，不暴露真实 key。 */
  id: string
  /** 目录顺序（后端返回顺序），用于稳定排序。 */
  catalogIndex: number
  title: string
  description: string
  category: AchievementCategory | null
  rarity: AchievementRarity | null
  hidden: boolean
  unlocked: boolean
  unlockedAt: string | null
  progress: number | null
  target: number | null
  meta: AchievementMeta | null
}

const toWallAchievement = (item: AchievementItem, catalogIndex: number): WallAchievement => {
  // 隐藏且未解锁：只给通用占位，不泄露任何可推断信息。
  if (item.hidden && !item.unlocked) {
    return {
      id: `hidden-${catalogIndex}`,
      catalogIndex,
      title: "???",
      description: "解锁后揭晓",
      category: null,
      rarity: null,
      hidden: true,
      unlocked: false,
      unlockedAt: null,
      progress: null,
      target: null,
      meta: null,
    }
  }

  const meta = PUBLIC_META_BY_KEY.get(item.key) ?? null
  // 未解锁进度只认「目标 > 0 且进度是可信数字」的渐进项；后端未解锁项可能把取值清空。
  const trustedProgress =
    !item.unlocked &&
    typeof item.target === "number" &&
    item.target > 0 &&
    typeof item.progress === "number" &&
    Number.isFinite(item.progress)
      ? Math.min(item.progress, item.target)
      : null

  return {
    id: item.key,
    catalogIndex,
    title: meta?.name ?? item.title ?? "成就",
    description: meta?.description ?? item.description ?? "已解锁成就",
    category: meta?.category ?? null,
    rarity: meta?.rarity ?? null,
    hidden: item.hidden,
    unlocked: item.unlocked,
    unlockedAt: item.unlocked_at ?? null,
    progress: trustedProgress,
    target: trustedProgress === null ? null : (item.target ?? null),
    meta,
  }
}

/** 把后端响应组合成墙数据（保持目录顺序）。 */
export const combineAchievements = (response: AchievementsResponse): WallAchievement[] =>
  response.items.map((item, index) => toWallAchievement(item, index))

export type CategoryFilter = "ALL" | AchievementCategory
export type StatusFilter = "ALL" | "UNLOCKED" | "LOCKED"
export type RarityFilter = "ALL" | AchievementRarity
export type SortMode = "RECENT" | "CATALOG" | "RARITY"

const RARITY_RANK: Record<AchievementRarity, number> = {
  common: 1,
  uncommon: 2,
  rare: 3,
  legendary: 4,
}

/**
 * 筛选：三类条件取交集。
 * 隐藏未解锁卡只参与「全部」分类与「全部」稀有度，进入「全部」「未解锁」状态。
 */
export const filterAchievements = (
  items: WallAchievement[],
  category: CategoryFilter,
  status: StatusFilter,
  rarity: RarityFilter,
): WallAchievement[] =>
  items.filter((item) => {
    if (status === "UNLOCKED" && !item.unlocked) return false
    if (status === "LOCKED" && item.unlocked) return false
    if (category !== "ALL" && item.category !== category) return false
    if (rarity !== "ALL" && item.rarity !== rarity) return false
    return true
  })

const byCatalog = (a: WallAchievement, b: WallAchievement) => a.catalogIndex - b.catalogIndex

/** 隐藏未解锁卡恒排最后（0 在前，1 在后）。 */
const hiddenLast = (a: WallAchievement, b: WallAchievement) =>
  Number(a.hidden && !a.unlocked) - Number(b.hidden && !b.unlocked)

/** 排序：RECENT 已解锁按时间降序；CATALOG 目录序；RARITY 稀有度降序。 */
export const sortAchievements = (items: WallAchievement[], mode: SortMode): WallAchievement[] => {
  if (mode === "CATALOG") return [...items].sort(byCatalog)

  if (mode === "RARITY") {
    return [...items].sort((a, b) => {
      const hidden = hiddenLast(a, b)
      if (hidden !== 0) return hidden
      const rank =
        (RARITY_RANK[b.rarity ?? "common"] ?? 0) - (RARITY_RANK[a.rarity ?? "common"] ?? 0)
      return rank !== 0 ? rank : byCatalog(a, b)
    })
  }

  // RECENT：可见已解锁（时间降序）→ 可见未解锁（目录序）→ 隐藏未解锁。
  return [...items].sort((a, b) => {
    const hidden = hiddenLast(a, b)
    if (hidden !== 0) return hidden
    if (a.unlocked !== b.unlocked) return a.unlocked ? -1 : 1
    if (a.unlocked && b.unlocked) {
      const at = a.unlockedAt ? Date.parse(a.unlockedAt) : 0
      const bt = b.unlockedAt ? Date.parse(b.unlockedAt) : 0
      if (at !== bt) return bt - at
    }
    return byCatalog(a, b)
  })
}
