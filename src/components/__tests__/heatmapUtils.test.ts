import { describe, expect, it } from "vitest"
import {
  HEATMAP_LEVEL_PERCENT,
  buildCountMap,
  dateFromYearDay,
  heatmapLevel,
  resolveHeatmapColor,
} from "../heatmapUtils"

describe("buildCountMap", () => {
  it("按日期建立索引并按 O(1) 命中", () => {
    const map = buildCountMap([
      { date: "2024-01-01", count: 3 },
      { date: "2024-02-29", count: 7 },
    ])
    expect(map.get("2024-01-01")).toBe(3)
    expect(map.get("2024-02-29")).toBe(7)
    expect(map.get("2024-03-01")).toBeUndefined()
  })

  it("忽略空日期与非法次数，负值归零", () => {
    const map = buildCountMap([
      { date: "", count: 5 },
      { date: "2024-01-02", count: Number.NaN },
      { date: "2024-01-03", count: -2 },
      null as unknown as { date: string; count: number },
    ])
    expect(map.has("")).toBe(false)
    expect(map.get("2024-01-02")).toBe(0)
    expect(map.get("2024-01-03")).toBe(0)
    expect(map.size).toBe(2)
  })

  it("空数据返回空 Map", () => {
    expect(buildCountMap(null).size).toBe(0)
    expect(buildCountMap(undefined).size).toBe(0)
    expect(buildCountMap([]).size).toBe(0)
  })
})

describe("dateFromYearDay", () => {
  it("闰年 2 月 29 日", () => {
    expect(dateFromYearDay(2024, 60)).toBe("2024-02-29")
  })

  it("平年 3 月 1 日", () => {
    expect(dateFromYearDay(2023, 60)).toBe("2023-03-01")
  })

  it("首日与末日", () => {
    expect(dateFromYearDay(2024, 1)).toBe("2024-01-01")
    expect(dateFromYearDay(2024, 366)).toBe("2024-12-31")
  })
})

describe("heatmapLevel 与主题色阶", () => {
  it("阈值与旧实现一致（0/1/2/6/12 边界）", () => {
    expect(heatmapLevel(0)).toBe(0)
    expect(heatmapLevel(-1)).toBe(0)
    expect(heatmapLevel(Number.NaN)).toBe(0)
    expect(heatmapLevel(1)).toBe(1)
    expect(heatmapLevel(2)).toBe(2)
    expect(heatmapLevel(3)).toBe(3)
    expect(heatmapLevel(6)).toBe(3)
    expect(heatmapLevel(7)).toBe(4)
    expect(heatmapLevel(12)).toBe(4)
    expect(heatmapLevel(13)).toBe(5)
  })

  it("无提交返回透明，其余按主题变量 color-mix 计算", () => {
    expect(resolveHeatmapColor(0)).toBe("transparent")
    expect(resolveHeatmapColor(1)).toContain("var(--heatmap-ac-color)")
    expect(resolveHeatmapColor(1)).toContain(`${HEATMAP_LEVEL_PERCENT[1]}%`)
    expect(resolveHeatmapColor(13)).toContain(`${HEATMAP_LEVEL_PERCENT[5]}%`)
    expect(resolveHeatmapColor(13)).toContain("color-mix")
  })
})
