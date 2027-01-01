/**
 * useCursorList 行为：翻页 / 回退 / 换筛选重置 / 竞态 / 错误分类。
 *
 * 只锁请求参数与状态，不锁 DOM；链接形状按后端真实输出（cursor 排在 limit 前）。
 */
import { describe, expect, it, vi } from "vitest"
import { useCursorList } from "../useCursorList"

const ROW = (id: string) => ({ id })
const pageOf = (ids: string[], links: { next?: string | null; prev?: string | null } = {}) => ({
  items: ids.map(ROW),
  next: links.next ?? null,
  prev: links.prev ?? null,
})

/** 两页假数据：第一页 next 指向 c2，第二页没有 next */
const twoPageFetcher = (requested: (string | undefined)[]) => async (cursor?: string) => {
  requested.push(cursor)
  if (cursor === undefined) {
    return { data: pageOf(["a"], { next: "/api/x?cursor=c2&limit=20" }), problem: null }
  }
  return { data: pageOf(["b"]), problem: null }
}

describe("useCursorList", () => {
  it("翻页与回退：cursor 只从链接里取，回到第一页不带 cursor", async () => {
    const requested: (string | undefined)[] = []
    const state = useCursorList({ fetchPage: twoPageFetcher(requested) })

    await state.load()
    expect(state.rows.value.map((row) => row.id)).toEqual(["a"])
    expect(state.hasNext.value).toBe(true)
    expect(state.hasPrev.value).toBe(false)
    expect(state.depth.value).toBe(1)

    await state.goNext()
    expect(requested[1]).toBe("c2")
    expect(state.rows.value.map((row) => row.id)).toEqual(["b"])
    expect(state.hasNext.value).toBe(false)
    // 后端只回 next，上一页仍可用（靠后退栈）
    expect(state.hasPrev.value).toBe(true)
    expect(state.depth.value).toBe(2)

    await state.goPrev()
    expect(requested[2]).toBeUndefined()
    expect(state.rows.value.map((row) => row.id)).toEqual(["a"])
    expect(state.hasPrev.value).toBe(false)
    expect(state.depth.value).toBe(1)
  })

  it("刷新当前页：带的是链接里的游标，不是整条链接", async () => {
    const requested: (string | undefined)[] = []
    const state = useCursorList({ fetchPage: twoPageFetcher(requested) })
    await state.load()
    await state.goNext()
    await state.refresh()

    expect(requested.at(-1)).toBe("c2")
    expect(requested.at(-1)).not.toContain("&")
    expect(state.depth.value).toBe(2)
  })

  it("换筛选走 reload：清空后退栈并重拉第一页", async () => {
    const requested: (string | undefined)[] = []
    const state = useCursorList({ fetchPage: twoPageFetcher(requested) })
    await state.load()
    await state.goNext()
    expect(state.depth.value).toBe(2)

    await state.reload()
    expect(requested.at(-1)).toBeUndefined()
    expect(state.depth.value).toBe(1)
    expect(state.hasPrev.value).toBe(false)
    expect(state.rows.value.map((row) => row.id)).toEqual(["a"])
  })

  it("快速连点两次：后发请求先回，先发的旧响应被丢弃", async () => {
    const resolvers: ((value: unknown) => void)[] = []
    const state = useCursorList<{ items: { id: string }[] }>({
      fetchPage: () =>
        new Promise((resolve) => {
          resolvers.push(resolve as (value: unknown) => void)
        }),
    })

    const stale = state.load()
    const fresh = state.reload()
    expect(resolvers).toHaveLength(2)

    resolvers[1]!({ data: pageOf(["new"]), problem: null })
    await fresh
    resolvers[0]!({ data: pageOf(["stale"]), problem: null })
    await stale

    expect(state.rows.value.map((row) => row.id)).toEqual(["new"])
    expect(state.loading.value).toBe(false)
  })

  it("带游标的请求失败：清空数据并给出人话错误；onProblem 可覆盖文案并回退栈", async () => {
    const requested: (string | undefined)[] = []
    const reset = vi.fn()
    const state = useCursorList({
      fetchPage: async (cursor?: string) => {
        requested.push(cursor)
        if (cursor === undefined) {
          return { data: pageOf(["a"], { next: "/api/x?cursor=c2&limit=20" }), problem: null }
        }
        return {
          data: null,
          problem: {
            type: "about:blank",
            title: "INVALID_ARGUMENT",
            status: 400,
            code: "INVALID_ARGUMENT",
            detail: "参数 cursor 不合法。",
            trace_id: "t",
          },
        }
      },
      onProblem: (problem, ctx) => {
        if (!ctx.cursor) return undefined
        ctx.reset()
        reset()
        return "翻页位置已失效，已回到第一页，请重试。"
      },
    })

    await state.load()
    await state.goNext()
    expect(reset).toHaveBeenCalledTimes(1)
    expect(state.rows.value).toEqual([])
    expect(state.errorText.value.trim().length).toBeGreaterThan(0)
    expect(state.depth.value).toBe(1)
  })

  it("403：默认标无权限并给错误文案；silentForbidden 时只标无权限", async () => {
    const forbiddenProblem = {
      type: "about:blank",
      title: "PERMISSION_DENIED",
      status: 403,
      code: "PERMISSION_DENIED",
      detail: "无权执行该操作。",
      trace_id: "t",
    }
    const loud = useCursorList({
      fetchPage: async () => ({ data: null, problem: forbiddenProblem }),
    })
    await loud.load()
    expect(loud.forbidden.value).toBe(true)
    expect(loud.errorText.value).toBe(forbiddenProblem.detail)

    const quiet = useCursorList({
      fetchPage: async () => ({ data: null, problem: forbiddenProblem }),
      silentForbidden: (problem) => problem.status === 403,
    })
    await quiet.load()
    expect(quiet.forbidden.value).toBe(true)
    expect(quiet.errorText.value).toBe("")
  })

  it("fetchPage 主动跳过（返回空 data）：按空页处理，不报错", async () => {
    const state = useCursorList({ fetchPage: async () => ({ data: null, problem: null }) })
    await state.load()
    expect(state.rows.value).toEqual([])
    expect(state.errorText.value).toBe("")
    expect(state.loading.value).toBe(false)
  })

  it("清空：作废在途请求，迟到的响应不再写状态", async () => {
    let resolvePage: ((value: unknown) => void) | undefined
    const state = useCursorList<{ items: { id: string }[] }>({
      fetchPage: () =>
        new Promise((resolve) => {
          resolvePage = resolve as (value: unknown) => void
        }),
    })
    const pending = state.load()
    state.clear()
    resolvePage!({ data: pageOf(["late"]), problem: null })
    await pending

    expect(state.rows.value).toEqual([])
    expect(state.loading.value).toBe(false)
  })
})
