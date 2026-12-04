import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), logApiError: vi.fn() }))

vi.mock("../http", () => ({
  httpClient: { get: mocks.get, post: mocks.post },
  logApiError: mocks.logApiError,
}))

const { default: API } = await import("../api")

const ok = (data: unknown) => ({ status: 200, data, headers: {} })

describe("API.core.culture 契约（openapi Culture）", () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.post.mockReset()
    mocks.logApiError.mockReset()
  })

  it("list：category/page/pageSize 参数与 data 包装解析", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        message: "获取文章列表成功",
        data: {
          page: 1,
          pageSize: 10,
          total: 1,
          list: [
            {
              id: 3,
              category: "note",
              title: "线段树入门",
              summary: "从零开始",
              coverUrl: "/api/core/culture/asset?id=9",
              tags: ["数据结构"],
              status: "published",
              pinned: true,
              likeCount: 5,
              viewCount: 20,
              liked: true,
              favorited: false,
            },
          ],
        },
      }),
    )
    const response = await API.core.culture.list({ category: "note", page: 1, pageSize: 10 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/culture/list", {
      params: { page: 1, pageSize: 10, category: "note" },
    })
    expect(response.success).toBe(true)
    expect(response.data.total).toBe(1)
    expect(response.data.list[0]?.title).toBe("线段树入门")
    expect(response.data.list[0]?.tags).toEqual(["数据结构"])
    expect(response.data.list[0]?.pinned).toBe(true)
  })

  it("list：category 为空 / all 时不传参数", async () => {
    mocks.get.mockResolvedValue(
      ok({ code: 0, data: { page: 1, pageSize: 10, total: 0, list: [] } }),
    )
    await API.core.culture.list({ category: "all" })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/culture/list", {
      params: { page: 1, pageSize: 10 },
    })
  })

  it("article：详情字段与权限标记归一化", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        data: {
          id: 7,
          category: "news",
          title: "社团招新",
          contentMd: "# 招新",
          status: "pending",
          canEdit: true,
          canDelete: true,
          canReview: false,
          canPin: false,
          rejectReason: "",
        },
      }),
    )
    const response = await API.core.culture.article(7)
    expect(mocks.get).toHaveBeenCalledWith("/api/core/culture/article", { params: { id: 7 } })
    expect(response.data.id).toBe(7)
    expect(response.data.contentMd).toBe("# 招新")
    expect(response.data.canEdit).toBe(true)
    expect(response.data.canReview).toBe(false)
    expect(response.data.tags).toEqual([])
  })

  it("create：trim 文本、过滤空标签、保留 Markdown 源", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, data: { id: 11, status: "pending" } }))
    const response = await API.core.culture.create({
      category: "note",
      title: "  线段树入门 ",
      summary: " 从零开始 ",
      contentMd: "# 标题\n\n正文",
      coverAssetId: 9,
      tags: [" 数据结构 ", "", "数据结构"],
      pinned: true,
    })
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/article/create", {
      category: "note",
      title: "线段树入门",
      summary: "从零开始",
      contentMd: "# 标题\n\n正文",
      coverAssetId: 9,
      tags: ["数据结构", "数据结构"],
      pinned: true,
    })
    expect(response.data.id).toBe(11)
    expect(response.data.status).toBe("pending")
  })

  it("update：只提交出现的字段（局部更新）", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, data: { id: 11, status: "pending" } }))
    await API.core.culture.update({ id: 11, summary: " 新摘要 ", pinned: false })
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/article/update", {
      id: 11,
      summary: "新摘要",
      pinned: false,
    })
  })

  it("remove / review / like / favorite 路径与字段", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, message: "删除成功" }))
    await API.core.culture.remove(11)
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/article/delete", { id: 11 })

    mocks.post.mockResolvedValue(ok({ code: 0, data: { id: 11, status: "published" } }))
    await API.core.culture.review({ id: 11, approve: true, reason: " " })
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/article/review", {
      id: 11,
      approve: true,
      reason: "",
    })

    mocks.post.mockResolvedValue(ok({ code: 0, data: { liked: true, likeCount: 6 } }))
    const liked = await API.core.culture.like(11)
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/article/like", { id: 11 })
    expect(liked.data).toEqual({ liked: true, likeCount: 6 })

    mocks.post.mockResolvedValue(ok({ code: 0, data: { favorited: true, favoriteCount: 3 } }))
    const favorited = await API.core.culture.favorite(11)
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/article/favorite", { id: 11 })
    expect(favorited.data.favorited).toBe(true)
  })

  it("badge：待审数解析", async () => {
    mocks.get.mockResolvedValue(ok({ code: 0, data: { count: 4 } }))
    const response = await API.core.culture.badge()
    expect(mocks.get).toHaveBeenCalledWith("/api/core/culture/badge")
    expect(response.data.count).toBe(4)
  })

  it("myArticles / reviewList：status 与分页参数", async () => {
    mocks.get.mockResolvedValue(
      ok({ code: 0, data: { page: 1, pageSize: 10, total: 0, list: [] } }),
    )
    await API.core.culture.myArticles({ status: "rejected", page: 2, pageSize: 10 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/culture/my-articles", {
      params: { page: 2, pageSize: 10, status: "rejected" },
    })
    await API.core.culture.reviewList({ status: "pending" })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/culture/review/list", {
      params: { page: 1, pageSize: 10, status: "pending" },
    })
  })

  it("honors：列表解析 + 荣誉记录 CRUD 请求体归一化", async () => {
    mocks.get.mockResolvedValue(
      ok({
        code: 0,
        data: {
          page: 1,
          pageSize: 20,
          total: 1,
          list: [
            {
              id: 2,
              contestName: "ICPC 南京",
              awardLevel: "国家级",
              members: [{ userId: 5, name: "张三", username: "zhangsan", avatar: "" }],
              memberUserIds: [5],
              awardDate: "2026-05-01",
              certificateAssetId: 3,
              certificateUrl: "/api/core/culture/asset?id=3",
              articleId: 9,
              articleTitle: "游记",
            },
          ],
        },
      }),
    )
    const listed = await API.core.culture.honors({ page: 1, pageSize: 20 })
    expect(mocks.get).toHaveBeenCalledWith("/api/core/culture/honors", {
      params: { page: 1, pageSize: 20 },
    })
    expect(listed.data.list[0]?.members[0]?.name).toBe("张三")
    expect(listed.data.list[0]?.articleId).toBe(9)

    mocks.post.mockResolvedValue(ok({ code: 0, data: { id: 12 } }))
    await API.core.culture.honorCreate({
      contestName: " ICPC 南京 ",
      awardLevel: " 国家级 ",
      memberUserIds: [5, 0, 5, -1],
      awardDate: "2026-05-01",
      certificateAssetId: 3,
      articleId: 9,
      link: " https://icpc.example.com ",
    })
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/honors/create", {
      contestName: "ICPC 南京",
      awardLevel: "国家级",
      memberUserIds: [5],
      awardDate: "2026-05-01",
      certificateAssetId: 3,
      articleId: 9,
      link: "https://icpc.example.com",
    })

    mocks.post.mockResolvedValue(ok({ code: 0, data: { id: 12 } }))
    await API.core.culture.honorUpdate({ id: 12, contestName: "ICPC", awardLevel: "省级" })
    expect(mocks.post).toHaveBeenCalledWith(
      "/api/core/culture/honors/update",
      expect.objectContaining({ id: 12, contestName: "ICPC" }),
    )

    mocks.post.mockResolvedValue(ok({ code: 0, message: "删除成功" }))
    await API.core.culture.honorDelete(12)
    expect(mocks.post).toHaveBeenCalledWith("/api/core/culture/honors/delete", { id: 12 })
  })

  it("assetUpload：multipart FormData 上传并解析 assetId / url", async () => {
    mocks.post.mockResolvedValue(
      ok({
        code: 0,
        message: "上传成功",
        data: { assetId: 3, url: "/api/core/culture/asset?id=3" },
      }),
    )
    const file = new File([new Uint8Array([1, 2, 3])], "cover.png", { type: "image/png" })
    const response = await API.core.culture.assetUpload(file)
    expect(mocks.post).toHaveBeenCalledTimes(1)
    const [url, body] = mocks.post.mock.calls[0] || []
    expect(url).toBe("/api/core/culture/asset/upload")
    expect(body).toBeInstanceOf(FormData)
    expect(response.success).toBe(true)
    expect(response.data).toEqual({ assetId: 3, url: "/api/core/culture/asset?id=3" })
  })

  it("assetUpload：413 与类型错误透传中文提示", async () => {
    mocks.post.mockRejectedValue({
      response: { status: 413, data: { message: "图片不能超过 2MB" } },
      message: "Request failed",
    })
    const tooLarge = await API.core.culture.assetUpload(
      new File([new Uint8Array([1])], "big.jpg", { type: "image/jpeg" }),
    )
    expect(tooLarge.success).toBe(false)
    expect(tooLarge.message).toContain("2MB")

    mocks.post.mockResolvedValue(ok({ code: 400, message: "仅支持 jpg/png/webp 图片" }))
    const badType = await API.core.culture.assetUpload(
      new File([new Uint8Array([1])], "a.gif", { type: "image/gif" }),
    )
    expect(badType.success).toBe(false)
    expect(badType.message).toContain("jpg")
  })
})
