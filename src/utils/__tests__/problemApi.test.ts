import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), logApiError: vi.fn() }))

vi.mock("../http", () => ({
  httpClient: { get: mocks.get, post: mocks.post },
  logApiError: mocks.logApiError,
}))

const { default: API } = await import("../api")

const ok = (data: unknown) => ({ status: 200, data, headers: {} })

describe("API.core.problem.resolve 契约（POST /api/core/problem/resolve）", () => {
  beforeEach(() => {
    mocks.get.mockReset()
    mocks.post.mockReset()
    mocks.logApiError.mockReset()
  })

  it("POST 路径 + trim/去空行，并归一化 items/resolved/failed", async () => {
    mocks.post.mockResolvedValue(
      ok({
        code: 0,
        message: "解析成功",
        data: {
          resolved: 1,
          failed: 1,
          items: [
            {
              raw: "https://codeforces.com/problemset/problem/1679/B",
              ok: true,
              platform: "CodeForces",
              problemKey: "1679B",
              problemName: "B. Block Towers",
              problemUrl: "https://codeforces.com/problemset/problem/1679/B",
              known: true,
              mySolved: true,
              solvers: 1234,
              source: "url",
              errorCode: "",
              errorMessage: "",
            },
            { raw: "not-a-link", ok: false, errorCode: "LINK_NOT_URL", errorMessage: "不是链接" },
          ],
        },
      }),
    )
    const response = await API.core.problem.resolve({
      lines: ["  https://codeforces.com/problemset/problem/1679/B ", "", "not-a-link"],
    })
    expect(mocks.post).toHaveBeenCalledWith("/api/core/problem/resolve", {
      lines: ["https://codeforces.com/problemset/problem/1679/B", "not-a-link"],
    })
    expect(response.success).toBe(true)
    expect(response.data.resolved).toBe(1)
    expect(response.data.failed).toBe(1)
    expect(response.data.items).toHaveLength(2)
    expect(response.data.items[0]?.problemKey).toBe("1679B")
    expect(response.data.items[0]?.mySolved).toBe(true)
    expect(response.data.items[0]?.solvers).toBe(1234)
    expect(response.data.items[1]?.ok).toBe(false)
    expect(response.data.items[1]?.errorCode).toBe("LINK_NOT_URL")
    expect(response.data.items[1]?.solvers).toBe(0)
  })

  it("lines 收敛到 ≤20 条（后端契约上限）", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, data: { items: [], resolved: 0, failed: 0 } }))
    const lines = Array.from({ length: 25 }, (_, index) => "https://qoj.ac/problem/" + index)
    await API.core.problem.resolve({ lines })
    const payload = mocks.post.mock.calls[0]?.[1] as { lines: string[] }
    expect(payload.lines).toHaveLength(20)
    expect(payload.lines[0]).toBe("https://qoj.ac/problem/0")
  })

  it("业务失败（code≠0）返回 success=false 且透传 message", async () => {
    mocks.post.mockResolvedValue(ok({ code: 429, message: "解析太频繁，请稍后再试", data: {} }))
    const response = await API.core.problem.resolve({ lines: ["https://qoj.ac/problem/1"] })
    expect(response.success).toBe(false)
    expect(response.message).toBe("解析太频繁，请稍后再试")
    expect(response.data).toEqual({ items: [], resolved: 0, failed: 0 })
  })

  it("异常/空响应回退安全默认值", async () => {
    mocks.post.mockResolvedValue(ok({ code: 0, data: {} }))
    const response = await API.core.problem.resolve({ lines: [] })
    expect(response.success).toBe(true)
    expect(response.data).toEqual({ items: [], resolved: 0, failed: 0 })
  })
})
