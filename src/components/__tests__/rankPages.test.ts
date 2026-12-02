import { describe, expect, it } from "vitest"
import { buildPageWindow } from "../rankPages"

describe("buildPageWindow", () => {
  it("总页数不超过 3 时全量返回", () => {
    expect(buildPageWindow(1, 1)).toEqual([1])
    expect(buildPageWindow(2, 3)).toEqual([1, 2, 3])
  })

  it("首页与末页附近返回 3 个窗口页码", () => {
    expect(buildPageWindow(1, 10)).toEqual([1, 2, 3])
    expect(buildPageWindow(10, 10)).toEqual([8, 9, 10])
    expect(buildPageWindow(9, 10)).toEqual([8, 9, 10])
  })

  it("中间页返回当前页前后各一页", () => {
    expect(buildPageWindow(5, 10)).toEqual([4, 5, 6])
  })

  it("非法/越界输入回退到安全边界，不产生 NaN 页码", () => {
    expect(buildPageWindow(Number.NaN, 10)).toEqual([1, 2, 3])
    expect(buildPageWindow(-5, 10)).toEqual([1, 2, 3])
    expect(buildPageWindow(99, 10)).toEqual([8, 9, 10])
    expect(buildPageWindow(1, 0)).toEqual([])
    expect(buildPageWindow(1, Number.NaN)).toEqual([])
    expect(buildPageWindow(1, -3)).toEqual([])
  })
})
