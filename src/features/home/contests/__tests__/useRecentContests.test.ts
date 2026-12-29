/**
 * 首页「平台最近比赛」数据状态：区分首次加载与已出结果后的后台刷新。
 * 空态回访时 loading 只表示刷新在途，不能再被当成首载去显示 LoadingState。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { useRecentContests } from "../useRecentContests"

const entry = (index: number, title: string) => ({
  id: "01930000-0000-7000-8000-000000002" + String(100 + index),
  platform: "CODEFORCES",
  external_contest_id: String(1900 + index),
  title,
  url: "https://codeforces.com/contest/" + String(1900 + index),
  start_at: "2026-12-1" + String(index) + "T12:00:00Z",
  end_at: "2026-12-11T14:15:00Z",
  duration_seconds: 7200,
  phase: "UPCOMING",
})

const page = (items: Record<string, unknown>[]) => ({
  items,
  self: "/api/contest-calendar?limit=3",
  first: "/api/contest-calendar?limit=3",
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

describe("useRecentContests", () => {
  it("首次加载显示首载态；空结果后的刷新在途仍保持空态，不回到首载态", async () => {
    let calls = 0
    const gate = deferred<void>()
    server.use(
      http.get("/api/contest-calendar", async () => {
        calls += 1
        if (calls === 1) return HttpResponse.json(page([]))
        await gate.promise
        return HttpResponse.json(page([entry(1, "刷新后的赛程")]))
      }),
    )
    const state = useRecentContests()
    expect(state.loading.value).toBe(true)
    expect(state.hasSettled.value).toBe(false)
    expect(state.showInitialLoading.value).toBe(true)
    expect(state.isEmpty.value).toBe(false)

    await state.load()
    expect(state.loading.value).toBe(false)
    expect(state.hasSettled.value).toBe(true)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.isEmpty.value).toBe(true)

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

  it("失败后重试仍按首次加载显示加载态，恢复后回到正常结果", async () => {
    let calls = 0
    const gate = deferred<void>()
    server.use(
      http.get("/api/contest-calendar", async () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "赛程服务暂时不可用")
        await gate.promise
        return HttpResponse.json(page([entry(1, "恢复后的赛程")]))
      }),
    )
    const state = useRecentContests()
    await state.load()
    expect(state.hasSettled.value).toBe(false)
    expect(state.errorText.value).toContain("赛程服务暂时不可用")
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
      http.get("/api/contest-calendar", async () => {
        calls += 1
        if (calls === 1) return HttpResponse.json(page([entry(1, "旧赛程")]))
        await gate.promise
        return HttpResponse.json(page([entry(1, "新赛程")]))
      }),
    )
    const state = useRecentContests()
    await state.load()
    expect(state.items.value[0]?.title).toBe("旧赛程")

    const refreshing = state.load()
    expect(state.loading.value).toBe(true)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.items.value[0]?.title).toBe("旧赛程")

    gate.resolve()
    await refreshing
    expect(state.items.value[0]?.title).toBe("新赛程")
    expect(state.loading.value).toBe(false)
  })
})
