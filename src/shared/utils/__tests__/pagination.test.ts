import { describe, expect, it } from "vitest"
import {
  isLastPage,
  MAX_PAGE_SIZE,
  mergePageItems,
  normalizePageSize,
  totalPagesOf,
} from "../pagination"

describe("normalizePageSize", () => {
  it("非法/非正数回退到 fallback，超上限按上限", () => {
    expect(normalizePageSize(undefined, 5)).toBe(5)
    expect(normalizePageSize(0, 5)).toBe(5)
    expect(normalizePageSize(-1, 5)).toBe(5)
    expect(normalizePageSize(Number.NaN, 5)).toBe(5)
    expect(normalizePageSize(10, 5)).toBe(10)
    expect(normalizePageSize(9999, 5)).toBe(MAX_PAGE_SIZE)
  })
})

describe("isLastPage", () => {
  it("本页条数不足 pageSize 即最后一页", () => {
    expect(isLastPage(100, 100)).toBe(false)
    expect(isLastPage(99, 100)).toBe(true)
    expect(isLastPage(0, 100)).toBe(true)
    expect(isLastPage(5, 0)).toBe(true)
  })
})

describe("totalPagesOf", () => {
  it("兼容 int64 字符串并按 pageSize 向上取整", () => {
    expect(totalPagesOf(0, 5)).toBe(0)
    expect(totalPagesOf("12", 5)).toBe(3)
    expect(totalPagesOf(10, 5)).toBe(2)
    expect(totalPagesOf(Number.NaN, 5)).toBe(0)
  })
})

describe("mergePageItems", () => {
  it("按 key 去重并保持首次出现顺序", () => {
    const pages = [
      [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ],
      [
        { id: 2, name: "B(dup)" },
        { id: 3, name: "C" },
      ],
    ]
    expect(mergePageItems(pages, (item) => item.id).map((item) => item.name)).toEqual([
      "A",
      "B",
      "C",
    ])
  })
})
