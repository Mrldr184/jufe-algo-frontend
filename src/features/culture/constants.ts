/**
 * 文化域展示口径（栏目 / 状态 / 长度限制）。
 *
 * 与 08 §2.13 / private.yaml 的枚举逐值一致：HONOR 不在普通文章列表展示，
 * 只作荣誉墙条目的关联长文；文章列表 Tab 只有 NEWS/NOTE/GALLERY/CLUB。
 */
import type { CultureArticleCategory, CultureArticleStatus, CultureReviewStatus } from "./api"

export interface CultureCategoryOption {
  value: CultureArticleCategory
  label: string
  description: string
}

/** 普通文章列表可展示的 4 个栏目（HONOR 只走荣誉墙） */
export const CULTURE_ARTICLE_CATEGORIES: CultureCategoryOption[] = [
  { value: "NEWS", label: "新闻活动", description: "社团新闻、活动通知与回顾" },
  { value: "NOTE", label: "题解心得", description: "题解、学习笔记与训练心得" },
  { value: "GALLERY", label: "图集照片", description: "比赛现场、训练日常与照片集" },
  { value: "CLUB", label: "社团介绍", description: "社团章程、组织架构与招新" },
]

/** 荣誉长文栏目（不进普通列表，只作荣誉条目关联） */
export const CULTURE_HONOR_CATEGORY: CultureCategoryOption = {
  value: "HONOR",
  label: "荣誉长文",
  description: "荣誉墙条目的关联长文（不在普通文章列表展示）",
}

/** 投稿表单可选的栏目：staff 额外可写「荣誉长文」 */
export const CULTURE_EDITOR_CATEGORIES: CultureCategoryOption[] = [
  ...CULTURE_ARTICLE_CATEGORIES,
  CULTURE_HONOR_CATEGORY,
]

const CATEGORY_LABELS = new Map<CultureArticleCategory, string>(
  CULTURE_EDITOR_CATEGORIES.map((item) => [item.value, item.label]),
)

/** 栏目 → 中文名；未知值原样返回（不吞掉后端新枚举） */
export const cultureCategoryLabel = (category: unknown): string => {
  const value = String(category ?? "") as CultureArticleCategory
  return CATEGORY_LABELS.get(value) ?? value
}

const STATUS_LABELS: Record<CultureArticleStatus, string> = {
  DRAFT: "草稿",
  PENDING: "待审核",
  PUBLISHED: "已发布",
  REJECTED: "已驳回",
  // ARCHIVED 是历史状态：DELETE 已改为硬删除，不再产生新的 ARCHIVED 行；
  // 旧数据按「已删除」展示，只读、不可编辑，只能被删除清掉。
  ARCHIVED: "已删除",
}

/** 文章状态 → 中文名 */
export const cultureStatusLabel = (status: unknown): string =>
  STATUS_LABELS[String(status ?? "") as CultureArticleStatus] ?? "未知状态"

/** 文章状态 → 公共状态色类（.st.ok/.wait/.none/.bad） */
export const cultureStatusTone = (status: unknown): "ok" | "wait" | "none" | "bad" => {
  switch (String(status ?? "")) {
    case "PUBLISHED":
      return "ok"
    case "PENDING":
      return "wait"
    case "REJECTED":
      return "bad"
    case "ARCHIVED":
      return "bad"
    default:
      return "none"
  }
}

/** 审核动作 → 中文名（按钮/提示用） */
export const cultureReviewLabel = (status: CultureReviewStatus): string =>
  status === "PUBLISHED" ? "通过并发布" : "驳回投稿"

/* ---- 契约长度限制（前端先校验，后端仍会二次校验） ---- */
export const CULTURE_TITLE_MAX = 200
export const CULTURE_SUMMARY_MAX = 500
export const CULTURE_TAGS_MAX = 10
export const CULTURE_TAG_MAX_RUNES = 30
export const CULTURE_REJECT_REASON_MAX = 500
export const CULTURE_CONTEST_NAME_MAX = 200
export const CULTURE_AWARD_LEVEL_MAX = 100
export const CULTURE_HONOR_LINK_MAX = 512

/* ---- 图片上传限制（08 §2.13-4：≤2MB，仅 jpeg/png/webp） ---- */
export const CULTURE_UPLOAD_MAX_BYTES = 2 * 1024 * 1024
export const CULTURE_UPLOAD_TYPES = ["image/jpeg", "image/png", "image/webp"] as const
export const CULTURE_UPLOAD_ACCEPT = CULTURE_UPLOAD_TYPES.join(",")
