import { describe, expect, it, vi } from "vitest"

const listeners = new Map<string, Set<() => void>>()
const dispatched: string[] = []

vi.stubGlobal("window", {
  location: { origin: "https://algo.example.com" },
  addEventListener: (type: string, handler: () => void) => {
    if (!listeners.has(type)) listeners.set(type, new Set())
    listeners.get(type)?.add(handler)
  },
  removeEventListener: (type: string, handler: () => void) => {
    listeners.get(type)?.delete(handler)
  },
  dispatchEvent: (event: { type: string }) => {
    dispatched.push(event.type)
    listeners.get(event.type)?.forEach((handler) => handler())
    return true
  },
})

class FakeCustomEvent {
  type: string
  constructor(type: string) {
    this.type = type
  }
}

vi.stubGlobal("CustomEvent", FakeCustomEvent)

const {
  CULTURE_MAX_PINNED,
  CULTURE_UPDATED_EVENT,
  cultureArticlePath,
  cultureArticleTime,
  cultureAssetUrl,
  cultureCategoryDescription,
  cultureCategoryLabel,
  cultureShareUrl,
  cultureStatusClass,
  cultureStatusLabel,
  emitCultureUpdated,
  formatCultureCount,
  formatCultureDate,
  formatCultureDateTime,
  isHonorArticle,
  normalizeCultureTags,
  onCultureUpdated,
} = await import("../culture")

describe("文化板块展示口径（spec §9）", () => {
  it("5 栏目文案（含荣誉墙）与描述", () => {
    expect(cultureCategoryLabel("news")).toBe("新闻活动")
    expect(cultureCategoryLabel("note")).toBe("题解心得")
    expect(cultureCategoryLabel("gallery")).toBe("图集照片")
    expect(cultureCategoryLabel("honor")).toBe("荣誉墙")
    expect(cultureCategoryLabel("club")).toBe("社团介绍")
    expect(cultureCategoryLabel("other")).toBe("文化")
    expect(cultureCategoryDescription("note")).toContain("题解")
  })

  it("文章状态文案与色类", () => {
    expect(cultureStatusLabel("pending")).toBe("待审核")
    expect(cultureStatusLabel("published")).toBe("已发布")
    expect(cultureStatusLabel("rejected")).toBe("已驳回")
    expect(cultureStatusLabel("draft")).toBe("草稿")
    expect(cultureStatusLabel("archived")).toBe("已归档")
    expect(cultureStatusClass("published")).toBe("ok")
    expect(cultureStatusClass("pending")).toBe("wait")
    expect(cultureStatusClass("rejected")).toBe("bad")
    expect(cultureStatusClass("draft")).toBe("none")
  })

  it("时间格式化按北京时间，发布时间优先回退创建时间", () => {
    const seconds = Date.UTC(2026, 0, 2, 0, 30) / 1000 // 北京时间 2026-01-02 08:30
    expect(formatCultureDate(seconds)).toBe("2026-01-02")
    expect(formatCultureDateTime(seconds)).toBe("2026-01-02 08:30")
    expect(formatCultureDate(0)).toBe("—")
    expect(cultureArticleTime({ publishedAt: seconds, createdAt: 1 })).toBe(seconds)
    expect(cultureArticleTime({ publishedAt: 0, createdAt: 5 })).toBe(5)
    expect(cultureArticleTime({})).toBe(0)
  })

  it("大数字展示：≥1 万用「万」，其余千分位", () => {
    expect(formatCultureCount(0)).toBe("0")
    expect(formatCultureCount(999)).toBe("999")
    expect(formatCultureCount(1234)).toBe("1,234")
    expect(formatCultureCount(12345)).toBe("1.2 万")
  })

  it("图片出图地址统一走 /api/core/culture/asset?id=", () => {
    expect(cultureAssetUrl(8)).toBe("/api/core/culture/asset?id=8")
    expect(cultureAssetUrl(0)).toBe("")
    expect(cultureAssetUrl("bad")).toBe("")
  })

  it("文章路径 / 分享链接 / 荣誉长文判断", () => {
    expect(cultureArticlePath(12)).toBe("/culture/12")
    expect(cultureShareUrl(12)).toBe("https://algo.example.com/culture/12")
    expect(isHonorArticle("honor")).toBe(true)
    expect(isHonorArticle("news")).toBe(false)
  })

  it("置顶上限固定 3 篇", () => {
    expect(CULTURE_MAX_PINNED).toBe(3)
  })

  it("标签归一化：去空白 / 去重 / 过滤超长 / 限量", () => {
    expect(normalizeCultureTags([" 动态规划 ", "动态规划", "", "  ", "校赛"])).toEqual([
      "动态规划",
      "校赛",
    ])
    expect(normalizeCultureTags(["a".repeat(31)])).toEqual([])
    expect(normalizeCultureTags(["a", "a", "b"], 1)).toEqual(["a"])
  })

  it("文化变更事件可广播 / 取消监听", () => {
    dispatched.length = 0
    const handler = vi.fn()
    const stop = onCultureUpdated(handler)
    emitCultureUpdated()
    expect(dispatched).toContain(CULTURE_UPDATED_EVENT)
    expect(handler).toHaveBeenCalledTimes(1)
    stop()
    emitCultureUpdated()
    expect(handler).toHaveBeenCalledTimes(1)
  })
})
