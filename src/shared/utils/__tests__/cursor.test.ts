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

describe("游标分页工具（00 §5.1 #5）", () => {
  it("从 next 链接原样取 cursor（不解码）", () => {
    expect(cursorFromLink("/api/users?limit=20&cursor=eyJpZCI6MX0")).toBe("eyJpZCI6MX0")
    expect(cursorFromLink("/api/users?cursor=abc%3D%3D")).toBe("abc%3D%3D")
    expect(cursorFromLink("/api/users?limit=20")).toBeUndefined()
    expect(cursorFromLink("")).toBeUndefined()
    expect(cursorFromLink(null)).toBeUndefined()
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
