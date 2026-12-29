/**
 * 首页「公告」数据状态：区分首次加载与已出结果后的后台刷新。
 * 空态回访时 loading 只表示刷新在途，不能再被当成首载去显示 LoadingState。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse } from "@/test/msw/handlers"
import { useAnnouncements } from "../useAnnouncements"

const bulletin = (id: string, title: string, isPinned: boolean) => ({
  id,
  title,
  is_pinned: isPinned,
  author_id: "01930000-0000-7000-8000-000000000102",
  author_name: "李老师",
  created_at: "2026-12-08T02:00:00Z",
  updated_at: "2026-12-08T02:00:00Z",
})

const page = (items: Record<string, unknown>[]) => ({
  items,
  self: "/api/bulletins?limit=3",
  first: "/api/bulletins?limit=3",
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

describe("useAnnouncements", () => {
  it("首次加载显示首载态；空结果后的刷新在途仍保持空态，不回到首载态", async () => {
    let calls = 0
    const gate = deferred<void>()
    server.use(
      http.get("/api/bulletins", async () => {
        calls += 1
        if (calls === 1) return HttpResponse.json(page([]))
        await gate.promise
        return HttpResponse.json(page([bulletin("bulletin-1", "刷新后的公告", false)]))
      }),
    )
    const state = useAnnouncements()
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
      http.get("/api/bulletins", async () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", "公告服务暂时不可用")
        await gate.promise
        return HttpResponse.json(page([bulletin("bulletin-1", "恢复后的公告", false)]))
      }),
    )
    const state = useAnnouncements()
    await state.load()
    expect(state.hasSettled.value).toBe(false)
    expect(state.errorText.value).toContain("公告服务暂时不可用")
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
      http.get("/api/bulletins", async () => {
        calls += 1
        if (calls === 1) return HttpResponse.json(page([bulletin("old", "旧公告", false)]))
        await gate.promise
        return HttpResponse.json(page([bulletin("new", "新公告", false)]))
      }),
    )
    const state = useAnnouncements()
    await state.load()
    expect(state.items.value[0]?.title).toBe("旧公告")

    const refreshing = state.load()
    expect(state.loading.value).toBe(true)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.items.value[0]?.title).toBe("旧公告")

    gate.resolve()
    await refreshing
    expect(state.items.value[0]?.title).toBe("新公告")
    expect(state.loading.value).toBe(false)
  })
})
