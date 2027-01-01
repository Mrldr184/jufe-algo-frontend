/**
 * 首页「我的提交」数据状态：区分首次加载与已出结果后的后台刷新。
 * 空态回访时 loading 只表示刷新在途，不能再被当成首载去显示 LoadingState。
 */
import { describe, expect, it } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import {
  json,
  problemResponse,
  recentSubmission as submission,
  submissionsPage,
} from "@/test/msw/handlers"
import { useRecentSubmissions } from "../useRecentSubmissions"

const page = (items: Parameters<typeof submissionsPage>[0], excluded: string[] = []) =>
  submissionsPage(items, {
    path: "/api/submissions?limit=5",
    availability: { history_available: excluded.length === 0, excluded_platforms: excluded },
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
        if (calls === 1) return json(page([]))
        await gate.promise
        return json(page([submission(9, "AC")]))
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
    const loadFailure = "提交服务暂时不可用"
    server.use(
      http.get("/api/submissions", async () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", loadFailure)
        await gate.promise
        return json(page([submission(9, "AC")]))
      }),
    )
    const state = useRecentSubmissions()
    await state.load()
    expect(state.hasSettled.value).toBe(false)
    expect(state.errorText.value).toContain(loadFailure)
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
        if (calls === 1) return json(page([submission(1, "AC")]))
        await gate.promise
        return json(page([submission(9, "AC")]))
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
