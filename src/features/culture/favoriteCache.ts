/**
 * 我的收藏本机快照（离线兜底 / 写穿缓存）。
 *
 * 现状：服务端已提供收藏列表
 * GET /api/culture/articles?favorited=me，**列表页只认服务端**（useFavoriteArticles），
 * 本模块不再是「我的收藏」的数据来源，也不再让页面展示任何本机记录降级文案。
 *
 * 保留原因：文化详情页在收藏/取消收藏时仍会写本快照；
 * 它只作为离线兜底/调试用缓存，不与服务端列表合并、不参与分页与五态判断，
 * 避免形成「第二真相源」。待详情页去掉写入后可整体删除本文件。
 */
import type { CultureArticleDetail } from "./api"

/** 展示所需的最小快照（不存正文，避免把 Markdown 塞进 localStorage） */
export interface FavoriteSnapshot {
  id: string
  category: CultureArticleDetail["category"]
  title: string
  summary: string | null
  cover_asset_id: string | null
  author_name: string
  tags: string[]
  published_at: string | null
  /** 收藏时间（本机写入时间，ISO；仅用于排序展示） */
  favorited_at: string
}

const KEY_PREFIX = "jufe.favorites.v1."
const MAX_ITEMS = 100

const storageOf = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage
  } catch {
    return null
  }
}

const keyOf = (userId: string): string => KEY_PREFIX + userId

const read = (userId: string): FavoriteSnapshot[] => {
  const storage = storageOf()
  if (!storage || !userId) return []
  try {
    const raw = storage.getItem(keyOf(userId))
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (item): item is FavoriteSnapshot =>
        typeof item === "object" &&
        item !== null &&
        typeof (item as { id?: unknown }).id === "string",
    )
  } catch {
    return []
  }
}

const write = (userId: string, items: FavoriteSnapshot[]): void => {
  const storage = storageOf()
  if (!storage || !userId) return
  try {
    storage.setItem(keyOf(userId), JSON.stringify(items.slice(0, MAX_ITEMS)))
  } catch {
    // 隐私模式/配额满：静默降级（页面仍可按空态提示），不阻断收藏动作
  }
}

/** 本机收藏列表（最近收藏在前；换设备/清缓存后为空 —— 页面必须说明） */
export const listFavorites = (userId: string): FavoriteSnapshot[] =>
  read(userId).sort((a, b) => b.favorited_at.localeCompare(a.favorited_at))

/** 写入/更新一条收藏快照（重复收藏按 id 覆盖） */
export const rememberFavorite = (userId: string, article: CultureArticleDetail): void => {
  if (!userId || !article?.id) return
  const snapshot: FavoriteSnapshot = {
    id: article.id,
    category: article.category,
    title: article.title,
    summary: article.summary,
    cover_asset_id: article.cover_asset_id,
    author_name: article.author_name,
    tags: article.tags ?? [],
    published_at: article.published_at,
    favorited_at: new Date().toISOString(),
  }
  write(userId, [snapshot, ...read(userId).filter((item) => item.id !== snapshot.id)])
}

/** 取消收藏：从本机快照移除 */
export const forgetFavorite = (userId: string, articleId: string): void => {
  if (!userId || !articleId) return
  write(
    userId,
    read(userId).filter((item) => item.id !== articleId),
  )
}
/** 本机存储是否可用（隐私模式/配额满时为 false，页面走错误态而不是假装「没有收藏」） */
export const favoritesStorageAvailable = (): boolean => {
  const storage = storageOf()
  if (!storage) return false
  try {
    const probe = KEY_PREFIX + "__probe__"
    storage.setItem(probe, "1")
    storage.removeItem(probe)
    return true
  } catch {
    return false
  }
}

/** 收藏快照 → 列表卡片可用的最小文章投影（仅展示字段，不含正文） */
export const favoriteToArticle = (item: FavoriteSnapshot) => ({
  id: item.id,
  category: item.category,
  status: "PUBLISHED" as const,
  title: item.title,
  summary: item.summary,
  cover_asset_id: item.cover_asset_id,
  author_id: "",
  author_name: item.author_name,
  pinned: false,
  published_at: item.published_at,
  reject_reason: null,
  view_count: 0,
  like_count: 0,
  favorite_count: 0,
  tags: item.tags,
  created_at: item.favorited_at,
  updated_at: item.favorited_at,
})
