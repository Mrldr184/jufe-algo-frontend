/**
 * 二期文化板块展示口径与跨组件刷新事件（spec §9 / §11.3）。
 *
 * 1) 5 栏目 / 文章状态 / 文章与荣誉时间格式化只在这里映射一次，页面禁止手写 if-else；
 * 2) 文化写操作（投稿/编辑/删除/审核/点赞/收藏/荣誉 CRUD）成功后广播 CULTURE_UPDATED_EVENT：
 *    App.vue 侧栏「文化」待审红点与列表页据此刷新。
 */

import { shanghaiDateParts } from "./date"

export const CULTURE_UPDATED_EVENT = "juxfe:culture-updated"

/** 置顶上限（spec §9.2：最多 3 篇，后端 service 校验） */
export const CULTURE_MAX_PINNED = 3

/** 前端图片压缩目标体积（后端上限 2MB，R12/R18） */
export const CULTURE_MAX_IMAGE_BYTES = 500 * 1024

export type CultureCategory = "news" | "note" | "gallery" | "honor" | "club"
export type CultureStatus = "draft" | "pending" | "published" | "rejected" | "archived"

/** 5 栏目的展示名与简介（列表 Tab / 详情徽章 / 表单共用） */
export const CULTURE_CATEGORIES: Array<{
  key: CultureCategory
  label: string
  description: string
}> = [
  { key: "news", label: "新闻活动", description: "社团新闻、活动通知与回顾" },
  { key: "note", label: "题解心得", description: "题解、学习笔记与训练心得" },
  { key: "gallery", label: "图集照片", description: "比赛现场、训练日常与照片集" },
  { key: "honor", label: "荣誉墙", description: "获奖记录与荣誉长文" },
  { key: "club", label: "社团介绍", description: "社团章程、组织架构与招新" },
]

/** 普通文章列表可展示的栏目（honor 只走荣誉墙接口） */
export const CULTURE_ARTICLE_CATEGORIES = CULTURE_CATEGORIES.filter((item) => item.key !== "honor")

/** 广播文化数据变更（浏览器环境下安全调用） */
export const emitCultureUpdated = (): void => {
  if (typeof window === "undefined") return
  window.dispatchEvent(new CustomEvent(CULTURE_UPDATED_EVENT))
}

/** 监听文化数据变更；返回取消监听函数 */
export const onCultureUpdated = (handler: () => void): (() => void) => {
  if (typeof window === "undefined") return () => {}
  window.addEventListener(CULTURE_UPDATED_EVENT, handler)
  return () => window.removeEventListener(CULTURE_UPDATED_EVENT, handler)
}

/** 栏目 ID → 中文展示名；未知值回退「文化」 */
export const cultureCategoryLabel = (category: unknown): string =>
  CULTURE_CATEGORIES.find((item) => item.key === String(category || ""))?.label || "文化"

/** 栏目描述（表单内提示用） */
export const cultureCategoryDescription = (category: unknown): string =>
  CULTURE_CATEGORIES.find((item) => item.key === String(category || ""))?.description || ""

/** 文章状态文案（spec §9.2 状态机） */
export const cultureStatusLabel = (status: unknown): string => {
  switch (String(status || "")) {
    case "draft":
      return "草稿"
    case "pending":
      return "待审核"
    case "published":
      return "已发布"
    case "rejected":
      return "已驳回"
    case "archived":
      return "已归档"
    default:
      return "未知状态"
  }
}

/** 文章状态 → 公共状态色类（.st.ok/.wait/.none/.bad） */
export const cultureStatusClass = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (String(status || "")) {
    case "published":
      return "ok"
    case "pending":
      return "wait"
    case "rejected":
      return "bad"
    default:
      return "none"
  }
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD；0 / 非法值返回「—」 */
export const formatCultureDate = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  return (
    parts.year +
    "-" +
    String(parts.month).padStart(2, "0") +
    "-" +
    String(parts.day).padStart(2, "0")
  )
}

/** 秒级时间戳 → 北京时间 YYYY-MM-DD HH:mm；0 / 非法值返回「—」 */
export const formatCultureDateTime = (seconds: unknown): string => {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return "—"
  const parts = shanghaiDateParts(new Date(value * 1000))
  return (
    formatCultureDate(value) +
    " " +
    String(parts.hour).padStart(2, "0") +
    ":" +
    String(parts.minute).padStart(2, "0")
  )
}

/** 文章发布时间优先（publishedAt），未发布回退创建时间 */
export const cultureArticleTime = (article: {
  publishedAt?: number
  createdAt?: number
}): number => {
  const publishedAt = Number(article?.publishedAt) || 0
  return publishedAt > 0 ? publishedAt : Number(article?.createdAt) || 0
}

/** 大数字展示：≥10000 显示「x.x 万」，其余千分位 */
export const formatCultureCount = (value: unknown): string => {
  const number = Number(value)
  if (!Number.isFinite(number) || number <= 0) return "0"
  if (number >= 10000) return (number / 10000).toFixed(1).replace(/\.0$/, "") + " 万"
  return number.toLocaleString("zh-CN")
}

/** 图片出图地址：统一用 query 形式（后端 /culture/asset?id=） */
export const cultureAssetUrl = (assetId: unknown): string => {
  const id = Number(assetId) || 0
  return id > 0 ? "/api/core/culture/asset?id=" + id : ""
}

/** 文章站内路径 */
export const cultureArticlePath = (id: unknown): string => "/culture/" + (Number(id) || 0)

/** 文章分享链接（绝对地址；仅浏览器环境有效） */
export const cultureShareUrl = (id: unknown): string => {
  const path = cultureArticlePath(id)
  if (typeof window === "undefined") return path
  return window.location.origin + path
}

/** 是否荣誉长文（category=honor 的文章只作为荣誉墙关联长文） */
export const isHonorArticle = (category: unknown): boolean => String(category || "") === "honor"

/** 标签清洗：去空白/去重/限长，返回数组（表单提交前用） */
export const normalizeCultureTags = (tags: unknown[], maxTags = 20, maxRunes = 30): string[] => {
  const result: string[] = []
  const seen = new Set<string>()
  for (const raw of Array.isArray(tags) ? tags : []) {
    const tag = String(raw ?? "").trim()
    if (!tag || tag.length > maxRunes) continue
    if (seen.has(tag)) continue
    seen.add(tag)
    result.push(tag)
    if (result.length >= maxTags) break
  }
  return result
}
