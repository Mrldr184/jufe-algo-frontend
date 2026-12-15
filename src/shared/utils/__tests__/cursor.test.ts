import { describe, expect, it } from "vitest"
import {
  cursorFromLink,
  emptyTrail,
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
} from "../cursor"

describe("游标分页工具（《接口怎么走》 #5）", () => {
  it("从链接里取 cursor：与参数顺序、百分号编码无关（后端链接按参数名字典序拼）", () => {
    // 真实形状：base64url 的 V2 游标（128 字符，无 padding）；后端把 cursor 排在 limit 前面
    const cursor =
      "eyJ2IjoxLCJlIjoxNzk3MzM2MDAwLCJrIjoiMjAyNi0xMi0wOFQxMDozMDowMC4xMjM0NTY3ODlafDAxOTJmMGM0LTdhM2ItN2M0ZC04ZTlmLTAwMDAwMDAwYzAwMSJ9"
    expect(cursorFromLink(`/api/contests?cursor=${cursor}&limit=20`)).toBe(cursor)
    expect(cursorFromLink(`/api/contests?limit=20&cursor=${cursor}`)).toBe(cursor)
    expect(
      cursorFromLink(`/api/rankings?cursor=${cursor}&limit=20&period=CAREER&scope=GLOBAL`),
    ).toBe(cursor)
    expect(cursorFromLink("/api/users?limit=20&cursor=eyJpZCI6MX0")).toBe("eyJpZCI6MX0")
    expect(cursorFromLink("/api/x?cursor=a%2Bb&limit=20")).toBe("a+b")
    expect(cursorFromLink("/api/x?limit=20&cursor=")).toBeUndefined()
    expect(cursorFromLink("/api/users?limit=20")).toBeUndefined()
    expect(cursorFromLink("")).toBeUndefined()
    expect(cursorFromLink(null)).toBeUndefined()
    // 旧实现按 indexOf("cursor=") 切片，会把 &limit=20 吞进游标（t26 的 400 根因）
    expect(cursorFromLink(`/api/contests?cursor=${cursor}&limit=20`)).not.toContain("&")
  })

  it("next/prev 是否为空决定翻页可用性", () => {
    expect(hasNextPage({ next: "/api/users?cursor=x" })).toBe(true)
    expect(hasNextPage({ next: null })).toBe(false)
    expect(hasNextPage(null)).toBe(false)
    expect(hasPrevPage({ prev: "/api/users" })).toBe(true)
    expect(hasPrevPage({ prev: null })).toBe(false)
    expect(nextCursorOf({ next: "/api/users?limit=20&cursor=page2" })).toBe("page2")
  })

  it("前进/后退栈：不解析游标内容，只保存原始链接", () => {
    let trail = emptyTrail()
    expect(trailDepth(trail)).toBe(1)
    trail = trailForward(trail, "/api/users?cursor=page2")
    expect(trailDepth(trail)).toBe(2)
    trail = trailForward(trail, "/api/users?cursor=page3")
    expect(trailDepth(trail)).toBe(3)
    trail = trailBack(trail)
    expect(trailDepth(trail)).toBe(2)
    trail = trailBack(trail)
    expect(trailDepth(trail)).toBe(1)
    // 第一页再后退保持原地
    expect(trailBack(trail)).toEqual(trail)
  })

  it("上一页可用性由后退栈决定（服务端 prev 只有排行榜会回）", () => {
    // 空栈 / 未翻过 = 第一页
    expect(trailHasPrev(null)).toBe(false)
    expect(trailHasPrev(undefined)).toBe(false)
    expect(trailHasPrev(trailReset())).toBe(false)

    // 单页列表：没有下一页可翻，栈保持空
    const single = trailReset()
    expect(trailHasPrev(single)).toBe(false)

    // 翻一页后可用，回退后再次禁用
    let trail = trailForward(trailReset(), "/api/contests?limit=20&cursor=page2")
    expect(trailHasPrev(trail)).toBe(true)
    trail = trailForward(trail, "/api/contests?limit=20&cursor=page3")
    expect(trailHasPrev(trail)).toBe(true)
    trail = trailBack(trail)
    expect(trailHasPrev(trail)).toBe(true)
    trail = trailBack(trail)
    expect(trailHasPrev(trail)).toBe(false)
    expect(trail.current).toBeUndefined()
  })
})
