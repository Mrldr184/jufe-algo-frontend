/**
 * 首页「我的提交」数据状态：区分首次加载与已出结果后的后台刷新。
 * 空态回访时 loading 只表示刷新在途，不能再被当成首载去显示 LoadingState。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { useRecentSubmissions } from "../useRecentSubmissions"

const USER_ID = "01930000-0000-7000-8000-000000000101"

const submission = (index: number, verdict: string) => ({
  id: "01930000-0000-7000-8000-000000001" + String(100 + index),
  user_id: USER_ID,
  platform: "CODEFORCES",
  problem_key: "190" + String(index) + "A",
  problem_name: "测试题 " + String(index),
  verdict,
  language: "GNU C++17",
  submitted_at: "2026-12-08T0" + String(index) + ":00:00Z",
})

const page = (items: Record<string, unknown>[], excluded: string[] = []) => ({
  items,
  availability: { history_available: excluded.length === 0, excluded_platforms: excluded },
  self: "/api/submissions?limit=5",
  first: "/api/submissions?limit=5",
  prev: null,
  next: null,
  last: "",
})

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("useRecentSubmissions", () => {
  it("首次加载显示首载态；空结果后的刷新在途仍保持空态，不回到首载态", async () => {
    let calls = 0
    const gate = deferred<void>()
    server.use(
      http.get("/api/submissions", async () => {
        calls += 1
        if (calls === 1) return HttpResponse.json(page([]))
        await gate.promise
        return HttpResponse.json(page([submission(9, "AC")]))
      }),
    )
    const state = useRecentSubmissions()
    expect(state.loading.value).toBe(true)
    expect(state.hasSettled.value).toBe(false)
    expect(state.showInitialLoading.value).toBe(true)
    expect(state.isEmpty.value).toBe(false)

    await state.load()
    expect(state.loading.value).toBe(false)
    expect(state.hasSettled.value).toBe(true)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.isEmpty.value).toBe(true)
    expect(state.availability.value?.history_available).toBe(true)

    const refreshing = state.load()
    expect(state.loading.value).toBe(true)
    expect(state.hasSettled.value).toBe(true)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.isEmpty.value).toBe(true)

    gate.resolve()
    await refreshing
    expect(state.loading.value).toBe(false)
    expect(state.items.value).toHaveLength(1)
    expect(state.isEmpty.value).toBe(false)
    expect(state.showInitialLoading.value).toBe(false)
  })

  it("失败后重试仍按首次加载显示加载态，且不保留失败前的可用性说明", async () => {
    let calls = 0
    const gate = deferred<void>()
    server.use(
      http.get("/api/submissions", async () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "提交服务暂时不可用")
        await gate.promise
        return HttpResponse.json(page([submission(9, "AC")]))
      }),
    )
    const state = useRecentSubmissions()
    await state.load()
    expect(state.hasSettled.value).toBe(false)
    expect(state.errorText.value).toContain("提交服务暂时不可用")
    expect(state.availability.value).toBeNull()
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.isEmpty.value).toBe(false)

    const retrying = state.load()
    expect(state.errorText.value).toBe("")
    expect(state.hasSettled.value).toBe(false)
    expect(state.showInitialLoading.value).toBe(true)
    expect(state.isEmpty.value).toBe(false)

    gate.resolve()
    await retrying
    expect(state.items.value).toHaveLength(1)
    expect(state.errorText.value).toBe("")
    expect(state.showInitialLoading.value).toBe(false)
  })

  it("已有数据刷新在途保留旧数据并标为刷新，不显示首载态", async () => {
    let calls = 0
    const gate = deferred<void>()
    server.use(
      http.get("/api/submissions", async () => {
        calls += 1
        if (calls === 1) return HttpResponse.json(page([submission(1, "AC")]))
        await gate.promise
        return HttpResponse.json(page([submission(9, "AC")]))
      }),
    )
    const state = useRecentSubmissions()
    await state.load()
    expect(state.items.value[0]?.problem_key).toBe("1901A")

    const refreshing = state.load()
    expect(state.loading.value).toBe(true)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.items.value[0]?.problem_key).toBe("1901A")

    gate.resolve()
    await refreshing
    expect(state.items.value[0]?.problem_key).toBe("1909A")
    expect(state.loading.value).toBe(false)
  })
})
