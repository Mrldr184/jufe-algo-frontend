/**
 * 首页「全站排行榜」数据状态：区分首次加载与已出结果后的后台刷新。
 * 空态回访时 loading 只表示刷新在途，不能再被当成首载去显示 LoadingState。
 */
import { describe, expect, it } from "vitest"
import { http } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, json } from "@/test/msw/handlers"
import { useHomeRanking } from "../useHomeRanking"

const row = (rank: number, name: string) => ({
  rank,
  user_id: "01930000-0000-7000-8000-00000000070" + String(rank),
  username: "user_" + String(rank),
  name,
  role: "STUDENT",
  score: 1420 - rank * 10,
  week_score: 12,
  class_name: "2202 班",
})

const rankings = (items: Record<string, unknown>[]) => ({
  items,
  scope: "GLOBAL",
  period: "CAREER",
  generated_at: "2026-12-08T03:00:00Z",
  expires_at: "2026-12-08T04:00:00Z",
  self: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
  first: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
  prev: null,
  next: null,
  last: "/api/rankings?scope=GLOBAL&period=CAREER&limit=10",
})

const deferred = <T>() => {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("useHomeRanking", () => {
  it("首次加载显示首载态；空结果后的刷新在途仍保持空态，不回到首载态", async () => {
    let calls = 0
    const gate = deferred<void>()
    const refreshedName = "刷新后的榜首"
    server.use(
      http.get("/api/rankings", async () => {
        calls += 1
        if (calls === 1) return json(rankings([]))
        await gate.promise
        return json(rankings([row(1, refreshedName)]))
      }),
    )
    const state = useHomeRanking()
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
    expect(state.rows.value).toHaveLength(1)
    expect(state.rows.value[0]?.name).toBe(refreshedName)
    expect(state.isEmpty.value).toBe(false)
    expect(state.showInitialLoading.value).toBe(false)
  })

  it("失败后重试仍按首次加载显示加载态，恢复后回到正常结果", async () => {
    let calls = 0
    const gate = deferred<void>()
    const loadFailure = "榜单暂时不可用"
    server.use(
      http.get("/api/rankings", async () => {
        calls += 1
        if (calls === 1) return problemResponse(500, "INTERNAL", loadFailure)
        await gate.promise
        return json(rankings([row(1, "恢复后的榜首")]))
      }),
    )
    const state = useHomeRanking()
    await state.load()
    expect(state.hasSettled.value).toBe(false)
    expect(state.errorText.value).toContain(loadFailure)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.isEmpty.value).toBe(false)

    const retrying = state.load()
    expect(state.errorText.value).toBe("")
    expect(state.hasSettled.value).toBe(false)
    expect(state.showInitialLoading.value).toBe(true)
    expect(state.isEmpty.value).toBe(false)

    gate.resolve()
    await retrying
    expect(state.rows.value).toHaveLength(1)
    expect(state.errorText.value).toBe("")
    expect(state.showInitialLoading.value).toBe(false)
  })

  it("已有数据刷新在途保留旧行并标为刷新，不显示首载态", async () => {
    let calls = 0
    const gate = deferred<void>()
    const oldName = "旧榜首"
    const newName = "新榜首"
    server.use(
      http.get("/api/rankings", async () => {
        calls += 1
        if (calls === 1) return json(rankings([row(1, oldName)]))
        await gate.promise
        return json(rankings([row(1, newName)]))
      }),
    )
    const state = useHomeRanking()
    await state.load()
    expect(state.rows.value[0]?.name).toBe(oldName)

    const refreshing = state.load()
    expect(state.loading.value).toBe(true)
    expect(state.showInitialLoading.value).toBe(false)
    expect(state.rows.value[0]?.name).toBe(oldName)

    gate.resolve()
    await refreshing
    expect(state.rows.value[0]?.name).toBe(newName)
    expect(state.loading.value).toBe(false)
  })
})
