import { beforeEach, describe, expect, it, vi } from "vitest"

const storage = new Map<string, string>()

vi.stubGlobal("localStorage", {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => {
    storage.set(key, String(value))
  },
  removeItem: (key: string) => {
    storage.delete(key)
  },
  clear: () => {
    storage.clear()
  },
})

const { default: AnnoStore, parseStoredAnnos } = await import("../anno")

describe("公告本地缓存容错（FE-12）", () => {
  beforeEach(() => {
    storage.clear()
  })

  it("JSON 损坏时返回空列表而不是抛异常", () => {
    storage.set("annos", "{not-json")
    expect(AnnoStore.getStorageAnnos()).toEqual([])
  })

  it("缓存不是数组时按空列表处理", () => {
    storage.set("annos", JSON.stringify({ id: 1 }))
    expect(AnnoStore.getStorageAnnos()).toEqual([])
  })

  it("合法缓存正常读取", () => {
    storage.set("annos", JSON.stringify([{ id: 2, content: "x", type: "info", isclosed: false }]))
    expect(AnnoStore.getStorageAnnos()).toHaveLength(1)
    expect(AnnoStore.getStorageAnnos()[0].id).toBe(2)
  })

  it("缓存损坏时 addStorageAnno 仍可写入新公告", () => {
    storage.set("annos", "broken")
    AnnoStore.addStorageAnno({ id: 3, content: "new", type: "info", isclosed: false })
    expect(AnnoStore.getStorageAnnos()).toEqual([
      { id: 3, content: "new", type: "info", isclosed: false },
    ])
  })

  it("parseStoredAnnos 对空值与脏数据安全", () => {
    expect(parseStoredAnnos(null)).toEqual([])
    expect(parseStoredAnnos("")).toEqual([])
    expect(parseStoredAnnos("123")).toEqual([])
    expect(parseStoredAnnos('[{"id":9}]')).toEqual([{ id: 9 }])
  })
})
