// 文化域（文章 / 荣誉）响应 fixture 与 builder。
import type { CultureArticle, CultureArticleDetail, CultureHonor } from "@/features/culture"

/** 文化列表文章基准 fixture（已发布）；测试按场景覆盖字段 */
export const CULTURE_ARTICLE: CultureArticle = {
  id: "01930000-0000-7000-8000-000000000911",
  category: "NOTE",
  status: "PUBLISHED",
  title: "线段树入门：从递归到迭代",
  summary: "把区间操作拆成可合并的标记，配合两道例题。",
  cover_asset_id: null,
  author_id: "01930000-0000-7000-8000-000000000001",
  author_name: "张三",
  pinned: false,
  published_at: "2026-12-08T10:00:00Z",
  reject_reason: null,
  view_count: 128,
  like_count: 42,
  favorite_count: 3,
  tags: ["线段树", "题解"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
}

export const cultureArticle = (overrides: Partial<CultureArticle> = {}): CultureArticle => ({
  ...CULTURE_ARTICLE,
  ...overrides,
})

/** 文化详情文章 fixture：列表字段 + 正文与当前用户互动状态 */
export const cultureArticleDetail = (
  overrides: Partial<CultureArticleDetail> = {},
): CultureArticleDetail => ({
  ...CULTURE_ARTICLE,
  content_md: "",
  liked: false,
  favorited: false,
  ...overrides,
})

/** 荣誉墙条目基准 fixture；member name=null 表示已删号成员 */
export const CULTURE_HONOR: CultureHonor = {
  id: "01930000-0000-7000-8000-000000000961",
  contest_name: "2026 年 ICPC 江西省赛",
  award_level: "国家级一等奖",
  member_user_ids: ["01930000-0000-7000-8000-000000000971", "01930000-0000-7000-8000-000000000972"],
  members: [
    { user_id: "01930000-0000-7000-8000-000000000971", name: "张三" },
    { user_id: "01930000-0000-7000-8000-000000000972", name: null },
  ],
  awarded_on: "2026-11-20",
  certificate_asset_id: "01930000-0000-7000-8000-000000000981",
  article_id: "01930000-0000-7000-8000-000000000991",
  link: null,
  created_by: "01930000-0000-7000-8000-000000000002",
  created_at: "2026-11-21T10:00:00Z",
  updated_at: "2026-11-21T10:00:00Z",
}

export const cultureHonor = (overrides: Partial<CultureHonor> = {}): CultureHonor => ({
  ...CULTURE_HONOR,
  ...overrides,
})
