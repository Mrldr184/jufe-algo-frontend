import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn(), logApiError: vi.fn() }))

vi.mock("../http", () => ({
  httpClient: { get: mocks.get },
  logApiError: mocks.logApiError,
}))

const { default: API } = await import("../api")

describe("group.list 契约（BIZ-15）", () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.logApiError.mockReset()
  })

  it("请求参数使用后端 proto 字段 page/size（不是 pageNum/pageSize）", async () => {
    mocks.get.mockResolvedValue({
      status: 200,
      data: { list: [{ id: 1, name: "A" }], total: "12" },
    })
    const response = await API.user.group.list(2, 5)
    expect(mocks.get).toHaveBeenCalledWith("/api/user/group/list", {
      params: { page: 2, size: 5 },
    })
    expect(response.success).toBe(true)
    expect(response.data.total).toBe(12)
    expect(response.data.totalPage).toBe(3)
    expect(response.data.currentPage).toBe(2)
  })

  it("listAll 循环取页直到不足一页，并按 id 去重聚合", async () => {
    mocks.get
      .mockResolvedValueOnce({
        status: 200,
        data: {
          list: [
            { id: 1, name: "A" },
            { id: 2, name: "B" },
          ],
          total: 3,
        },
      })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          list: [{ id: 2, name: "B(dup)" }],
          total: 3,
        },
      })

    const response = await API.user.group.listAll(2)

    expect(response.success).toBe(true)
    expect(mocks.get).toHaveBeenCalledTimes(2)
    expect(mocks.get.mock.calls[0][1]).toEqual({ params: { page: 1, size: 2 } })
    expect(mocks.get.mock.calls[1][1]).toEqual({ params: { page: 2, size: 2 } })
    expect(response.data.list.map((item) => item.name)).toEqual(["A", "B"])
    expect(response.data.total).toBe(3)
  })

  it("业务失败时透传后端 message 且不继续翻页", async () => {
    mocks.get.mockResolvedValue({
      status: 200,
      data: { code: 400, message: "参数错误" },
    })
    const response = await API.user.group.listAll()
    expect(response.success).toBe(false)
    expect(response.message).toBe("参数错误")
    expect(mocks.get).toHaveBeenCalledTimes(1)
  })
})
