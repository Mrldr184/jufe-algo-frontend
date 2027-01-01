/**
 * 文化文章删除：权限矩阵与删除结果（《文化与公告》 / private.yaml#deleteCultureArticle）。
 *
 * 期望来源：DELETE 需 confirm_title；作者本人或 staff（助教/教师/管理员）可删，任何状态都可删；
 * 其他学生 403（鉴权先于标题比对）；重复删 404 视作「已经没有这篇」；422 标题不符不算成功。
 *
 * 只驱动导出 composable 与传输层，断言权限布尔、请求形状（方法/query/CSRF）与结果状态，
 * 不锁 DOM 结构或文案措辞。
 */
import { beforeEach, describe, expect, it } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, json, noContent } from "@/test/msw/handlers"
import { installAuthClientHooks, useAuthStore, type UserRole } from "@/shared/stores/auth"
import { useCultureArticle } from "../useCultureArticle"
import type { CultureArticleDetail, CultureArticleStatus } from "../api"

const ARTICLE_ID = "01930000-0000-7000-8000-000000000921"
const AUTHOR_ID = "01930000-0000-7000-8000-0000000000a1"
const OTHER_ID = "01930000-0000-7000-8000-0000000000b2"
const CSRF = "csrf-culture-delete"
const ARTICLE_TITLE = "图论建模心得"

const article = (status: CultureArticleStatus, authorID = AUTHOR_ID): CultureArticleDetail => ({
  id: ARTICLE_ID,
  category: "NOTE",
  status,
  title: ARTICLE_TITLE,
  summary: "从建模到实现。",
  cover_asset_id: null,
  author_id: authorID,
  author_name: "作者甲",
  pinned: false,
  published_at: status === "PUBLISHED" ? "2026-12-08T10:00:00Z" : null,
  reject_reason: null,
  view_count: 58,
  like_count: 2,
  favorite_count: 1,
  tags: ["图论"],
  created_at: "2026-12-08T09:00:00Z",
  updated_at: "2026-12-08T10:00:00Z",
  content_md: "# 正文",
  liked: false,
  favorited: false,
})

const sessionUser = (id: string, role: UserRole) => ({
  id,
  username: "u_" + id.slice(-2),
  name: "用户" + id.slice(-2),
  role,
  student_id: null,
  avatar_url: "",
})

/** 每个用例：新 Pinia + 安装真实的 CSRF 来源（值来自会话）。 */
const prepare = (id: string, role: UserRole) => {
  setActivePinia(createPinia())
  installAuthClientHooks(() => {})
  useAuthStore().setSession({
    user: sessionUser(id, role),
    csrf_token: CSRF,
    must_change_password: false,
  })
}

/** 用给定状态/作者装载详情，返回 composable。 */
const loadArticle = async (status: CultureArticleStatus, authorID = AUTHOR_ID) => {
  server.use(http.get("/api/culture/articles/:id", () => json(article(status, authorID))))
  const detail = useCultureArticle(ARTICLE_ID)
  await detail.load()
  expect(detail.article.value?.status).toBe(status)
  return detail
}

describe("文化删除权限（作者 / staff / 学生）", () => {
  beforeEach(() => {
    server.resetHandlers()
  })

  it("作者本人：任何状态都可删（DRAFT/PENDING/REJECTED/PUBLISHED/ARCHIVED）", async () => {
    prepare(AUTHOR_ID, "STUDENT")
    for (const status of [
      "DRAFT",
      "PENDING",
      "REJECTED",
      "PUBLISHED",
      "ARCHIVED",
    ] as CultureArticleStatus[]) {
      const detail = await loadArticle(status)
      expect(detail.canDelete.value, status).toBe(true)
    }
  })

  it("staff（助教/教师/管理员）可删别人的文章，任何状态", async () => {
    for (const role of ["ASSISTANT", "TEACHER", "ADMIN"] as UserRole[]) {
      prepare(OTHER_ID, role)
      for (const status of ["PENDING", "PUBLISHED", "REJECTED"] as CultureArticleStatus[]) {
        const detail = await loadArticle(status)
        expect(detail.canDelete.value, role + "/" + status).toBe(true)
      }
    }
  })

  it("非作者学生与匿名用户没有删除入口", async () => {
    prepare(OTHER_ID, "STUDENT")
    const other = await loadArticle("PUBLISHED")
    expect(other.canDelete.value).toBe(false)

    // 匿名：连详情都读不到（401），canDelete 必须是 false 而不是默认放行。
    setActivePinia(createPinia())
    installAuthClientHooks(() => {})
    server.use(
      http.get("/api/culture/articles/:id", () =>
        problemResponse(401, "UNAUTHENTICATED", "请先登录。"),
      ),
    )
    const anonymous = useCultureArticle(ARTICLE_ID)
    await anonymous.load()
    expect(anonymous.article.value).toBeNull()
    expect(anonymous.canDelete.value).toBe(false)
  })
})

describe("删除请求与结果状态", () => {
  beforeEach(() => {
    server.resetHandlers()
  })

  it("成功后：DELETE 带 confirm_title 与 CSRF，详情清空并标记 notFound（页面据此回列表）", async () => {
    prepare(AUTHOR_ID, "STUDENT")
    const detail = await loadArticle("PUBLISHED")
    let method = ""
    let path = ""
    let confirmTitle: string | null = null
    let csrf: string | null = null
    server.use(
      http.delete("/api/culture/articles/:id", ({ request }) => {
        method = request.method
        const url = new URL(request.url)
        path = url.pathname
        confirmTitle = url.searchParams.get("confirm_title")
        csrf = request.headers.get("X-CSRF-Token")
        return noContent()
      }),
    )

    const result = await detail.remove(ARTICLE_TITLE)

    expect(method).toBe("DELETE")
    expect(path).toBe("/api/culture/articles/" + ARTICLE_ID)
    expect(confirmTitle).toBe(ARTICLE_TITLE)
    expect(csrf).toBe(CSRF)
    expect(result).toEqual({ removed: true, alreadyDeleted: false, message: "" })
    expect(detail.article.value).toBeNull()
    expect(detail.notFound.value).toBe(true)
    expect(detail.actionError.value).toBe("")
  })

  it("重复删 404：视作「已经删掉了」，removed=true + alreadyDeleted=true", async () => {
    prepare(AUTHOR_ID, "STUDENT")
    const detail = await loadArticle("PUBLISHED")
    server.use(
      http.delete("/api/culture/articles/:id", () =>
        problemResponse(404, "NOT_FOUND", "文章不存在。"),
      ),
    )

    const result = await detail.remove(ARTICLE_TITLE)

    expect(result.removed).toBe(true)
    expect(result.alreadyDeleted).toBe(true)
    expect(detail.notFound.value).toBe(true)
    expect(detail.article.value).toBeNull()
  })

  it("标题不符 422：不算成功，文章保留，错误来自后端 problem", async () => {
    prepare(AUTHOR_ID, "STUDENT")
    const detail = await loadArticle("PUBLISHED")
    const mismatchDetail = "确认标题与文章标题不一致"
    server.use(
      http.delete("/api/culture/articles/:id", () =>
        problemResponse(422, "UNPROCESSABLE", mismatchDetail),
      ),
    )

    const result = await detail.remove("错标题")

    expect(result.removed).toBe(false)
    expect(result.alreadyDeleted).toBe(false)
    expect(result.message).toContain(mismatchDetail)
    expect(detail.article.value).not.toBeNull()
    expect(detail.notFound.value).toBe(false)
    expect(detail.actionError.value).toContain(mismatchDetail)
  })

  it("后端 403：即使前端入口被绕过也不假装删除成功", async () => {
    prepare(OTHER_ID, "STUDENT")
    const detail = await loadArticle("PUBLISHED")
    const deniedDetail = "只有作者本人或 staff 可以删除文章。"
    server.use(
      http.delete("/api/culture/articles/:id", () =>
        problemResponse(403, "PERMISSION_DENIED", deniedDetail),
      ),
    )

    const result = await detail.remove(ARTICLE_TITLE)

    expect(result.removed).toBe(false)
    expect(detail.article.value).not.toBeNull()
    expect(detail.notFound.value).toBe(false)
    expect(detail.actionError.value).toContain(deniedDetail)
  })
})
