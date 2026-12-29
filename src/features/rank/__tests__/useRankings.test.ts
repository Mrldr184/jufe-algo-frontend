/**
 * useRankings 的 myRank 派生：同一 page、同一快照；加载保留旧值，失败/清空归零，不新增请求。
 */
import { beforeEach, describe, expect, it, vi } from "vitest"
import { createPinia, setActivePinia } from "pinia"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { problemResponse, rankingsPage } from "@/test/msw/handlers"
import { useRankings } from "../useRankings"

const SELF_ID = "01930000-0000-7000-8000-000000000001"

const makeSelf = (overrides: Record<string, unknown> = {}) => ({
  rank: 65,
  user_id: SELF_ID,
  username: "s20230001",
  name: "张三",
  role: "STUDENT",
  score: 420,
  week_score: 12,
  ...overrides,
})

const pageWith = (myRank: unknown, overrides: Record<string, unknown> = {}) => ({
  ...rankingsPage(false),
  my_rank: myRank,
  ...overrides,
})

const deferred = () => {
  let resolve!: () => void
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve }
}

describe("useRankings · myRank", () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it("初值 null；成功后取当前 page 的 my_rank；旧后端缺字段按 null，且不额外请求", async () => {
    let calls = 0
    let body: unknown = pageWith(makeSelf())
    server.use(
      http.get("/api/rankings", () => {
        calls += 1
        return HttpResponse.json(body)
      }),
    )
    const state = useRankings()
    expect(state.myRank.value).toBeNull()

    await state.load()
    expect(state.myRank.value).toEqual(makeSelf())
    expect(state.myRank.value).toEqual(state.page.value?.my_rank)
    expect(calls).toBe(1)

    body = rankingsPage(false)
    await state.reload()
    expect(state.myRank.value).toBeNull()
    expect(calls).toBe(2)
  })

  it("翻页加载中保留旧 page / 旧 myRank，新响应到达后与 rows 一起替换；每页只发一次请求", async () => {
    const page2Row = {
      ...rankingsPage().items[0],
      rank: 1,
      user_id: "01930000-0000-7000-8000-000000000099",
      name: "第二页甲",
    }
    const first = pageWith(makeSelf(), {
      next: "/api/rankings?limit=20&cursor=rank-page2",
    })
    const second = pageWith(makeSelf({ rank: 64, score: 500 }), {
      items: [page2Row],
      next: null,
    })
    let calls = 0
    const gate = deferred()
    server.use(
      http.get("/api/rankings", async ({ request }) => {
        calls += 1
        if (!new URL(request.url).searchParams.get("cursor")) return HttpResponse.json(first)
        await gate.promise
        return HttpResponse.json(second)
      }),
    )
    const state = useRankings()
    await state.load()
    expect(state.myRank.value).toEqual(makeSelf())
    expect(state.rows.value[0]).toMatchObject({ name: "张三" })

    const pending = state.goNext()
    expect(state.loading.value).toBe(true)
    expect(state.myRank.value).toEqual(makeSelf())
    expect(state.rows.value[0]).toMatchObject({ name: "张三" })
    expect(state.myRank.value).toEqual(state.page.value?.my_rank)
    await vi.waitFor(() => expect(calls).toBe(2))
    // 请求已在途，但旧数据仍在屏幕上
    expect(state.loading.value).toBe(true)
    expect(state.myRank.value).toEqual(makeSelf())
    expect(state.rows.value[0]).toMatchObject({ name: "张三" })

    gate.resolve()
    await pending
    expect(state.loading.value).toBe(false)
    expect(state.myRank.value).toEqual(makeSelf({ rank: 64, score: 500 }))
    expect(state.rows.value[0]).toMatchObject({ name: "第二页甲" })
    expect(calls).toBe(2)
  })

  it("失败与 clear 后 myRank 为 null；重新成功又取到新 page 的值", async () => {
    let fail = false
    server.use(
      http.get("/api/rankings", () =>
        fail
          ? problemResponse(500, "INTERNAL", "榜单服务暂时不可用")
          : HttpResponse.json(pageWith(makeSelf())),
      ),
    )
    const state = useRankings()
    await state.load()
    expect(state.myRank.value).toEqual(makeSelf())

    fail = true
    await state.refresh()
    expect(state.page.value).toBeNull()
    expect(state.errorText.value).not.toBe("")
    expect(state.myRank.value).toBeNull()

    fail = false
    await state.load()
    expect(state.myRank.value).toEqual(makeSelf())
    state.clear()
    expect(state.page.value).toBeNull()
    expect(state.myRank.value).toBeNull()
  })

  it("换周期 reload 后 myRank 跟当前 page 更新，不残留上一份榜单的值", async () => {
    const career = makeSelf({ rank: 65, score: 420 })
    const week = makeSelf({ rank: 12, score: 30, week_score: 7 })
    const seen: string[] = []
    server.use(
      http.get("/api/rankings", ({ request }) => {
        const period = new URL(request.url).searchParams.get("period") ?? "CAREER"
        seen.push(period)
        return HttpResponse.json(pageWith(period === "WEEK" ? week : career))
      }),
    )
    const state = useRankings()
    await state.load()
    expect(state.myRank.value).toEqual(career)

    await state.applyFilters({ period: "WEEK" })
    expect(state.period.value).toBe("WEEK")
    expect(state.myRank.value).toEqual(week)
    expect(seen).toEqual(["CAREER", "WEEK"])
  })
})
