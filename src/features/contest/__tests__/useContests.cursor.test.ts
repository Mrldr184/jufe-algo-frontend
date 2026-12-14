/**
 * 比赛列表游标翻页（t26 回归，写死那组真实形状）。
 *
 * 后端链接是 `/api/contests?cursor=<C>&limit=20`（url.Values.Encode 按参数名字典序，
 * cursor 排在 limit 前面）。旧实现按 indexOf("cursor=") 切片，会把 `&limit=20`
 * 一起当游标发出去，后端 base64url 解码在 `&` 处失败 → 400「参数 cursor 不合法」。
 * 这里只锁请求参数与数据，不碰 DOM。
 */
import { describe, expect, it } from "vitest"
import { http, HttpResponse } from "msw"
import { server } from "@/test/msw/server"
import { contestsPage } from "@/test/msw/handlers"
import { useContests } from "../useContests"

/** base64url 形状的游标：不含 &、=、% */
const CURSOR_PAGE2 = "eyJ2IjoxLCJrIjoicGFnZTIifQ"
const linkOf = (cursor: string) => `/api/contests?cursor=${cursor}&limit=20`

describe("useContests 游标翻页", () => {
  it("翻页 / 刷新 / 上一页：请求里的 cursor 是纯游标，不是整条链接", async () => {
    const seen: (string | null)[] = []
    server.use(
      http.get("/api/contests", ({ request }) => {
        const cursor = new URL(request.url).searchParams.get("cursor")
        seen.push(cursor)
        const page = contestsPage()
        return HttpResponse.json(
          cursor === CURSOR_PAGE2
            ? { ...page, prev: null, next: null }
            : { ...page, next: linkOf(CURSOR_PAGE2) },
        )
      }),
    )

    const state = useContests()
    await state.load()
    expect(seen).toEqual([null])
    expect(state.rows.value).toHaveLength(2)
    expect(state.depth.value).toBe(1)

    await state.goNext()
    expect(seen[1]).toBe(CURSOR_PAGE2)
    // 翻页后上一页可用（后端只回 next，靠前端后退栈）
    expect(state.depth.value).toBe(2)

    // 刷新当前页：拿回退栈里的链接切出 cursor，而不是把整条链接当 cursor
    await state.refresh()
    expect(seen[2]).toBe(CURSOR_PAGE2)
    expect(seen[2]).not.toContain("&")
    expect(state.depth.value).toBe(2)

    await state.goPrev()
    expect(seen[3]).toBeNull()
    expect(state.depth.value).toBe(1)
  })
})
