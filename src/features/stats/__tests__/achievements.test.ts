/**
 * 成就墙纯逻辑单测：元数据完整性、隐藏项防泄露、筛选与排序。
 *
 * 只锁数据语义（谁可见、怎么排），不锁组件结构。
 */
import { describe, expect, it } from "vitest"
import {
  combineAchievements,
  filterAchievements,
  sortAchievements,
  type WallAchievement,
} from "../achievements"
import { PUBLIC_ACHIEVEMENT_META } from "../achievementsMeta"
import type { AchievementItem, AchievementsResponse } from "../api"

/** 附录 G 中 hidden=true 的 key：绝不进入前端包。 */
const HIDDEN_KEYS = [
  "first-try-soul",
  "zero-legend",
  "luogu-at-four",
  "last-stand",
  "retirement-failed",
  "new-year-ac",
  "three-line-love-letter",
  "night-limited-skin",
  "undead-revival",
  "not-bro",
  "one-of-a-kind",
  "today-lucky-ac",
  "ququ-chan",
  "amnesia",
]

const item = (over: Partial<AchievementItem>): AchievementItem => ({
  key: "first-ac",
  title: "Hello AC",
  hidden: false,
  unlocked: false,
  progress: 0,
  ...over,
})

const response = (items: AchievementItem[]): AchievementsResponse => ({
  rule_version: "v1",
  items,
})

const wall = (over: Partial<WallAchievement>): WallAchievement => ({
  id: "k",
  catalogIndex: 0,
  title: "T",
  description: "D",
  category: "TOTAL",
  rarity: "common",
  hidden: false,
  unlocked: false,
  unlockedAt: null,
  progress: null,
  target: null,
  meta: null,
  ...over,
})

describe("公开成就元数据", () => {
  it("共 34 条，key 唯一", () => {
    expect(PUBLIC_ACHIEVEMENT_META).toHaveLength(34)
    expect(new Set(PUBLIC_ACHIEVEMENT_META.map((meta) => meta.key)).size).toBe(34)
  })

  it("分类分布为 总量6 / 时序20 / 全站6 / 团队2 / 账号0", () => {
    const count = (category: string) =>
      PUBLIC_ACHIEVEMENT_META.filter((meta) => meta.category === category).length
    expect(count("TOTAL")).toBe(6)
    expect(count("TIME")).toBe(20)
    expect(count("SITE")).toBe(6)
    expect(count("TEAM")).toBe(2)
    expect(count("ACCOUNT")).toBe(0)
  })

  it("隐藏成就的 key 不进入前端包", () => {
    const keys = new Set(PUBLIC_ACHIEVEMENT_META.map((meta) => meta.key))
    for (const hidden of HIDDEN_KEYS) {
      expect(keys.has(hidden)).toBe(false)
    }
  })
})

describe("combineAchievements 防泄露", () => {
  it("隐藏未解锁只给通用锁卡，不透出 key/名称/分类/稀有度/进度/时间", () => {
    const [result] = combineAchievements(
      response([item({ key: "first-try-soul", title: "一发入魂", hidden: true, unlocked: false })]),
    )
    expect(result.title).toBe("???")
    expect(result.description).toBe("解锁后揭晓")
    expect(result.category).toBeNull()
    expect(result.rarity).toBeNull()
    expect(result.progress).toBeNull()
    expect(result.target).toBeNull()
    expect(result.unlockedAt).toBeNull()
    expect(result.id).not.toContain("first-try-soul")
  })

  it("隐藏已解锁用后端名称展示，分类与稀有度留空", () => {
    const [result] = combineAchievements(
      response([item({ key: "first-try-soul", title: "一发入魂", hidden: true, unlocked: true })]),
    )
    expect(result.title).toBe("一发入魂")
    expect(result.category).toBeNull()
    expect(result.rarity).toBeNull()
  })

  it("公开未解锁展示前端元数据（名称/分类/稀有度）", () => {
    const [result] = combineAchievements(response([item({ key: "hundred-ac" })]))
    expect(result.title).toBe("百题斩")
    expect(result.category).toBe("TOTAL")
    expect(result.rarity).toBe("uncommon")
    expect(result.unlocked).toBe(false)
  })

  it("未解锁进度仅在 target>0 且 progress 为数字时可信", () => {
    const [withTarget] = combineAchievements(
      response([item({ key: "hundred-ac", progress: 39, target: 100 })]),
    )
    expect(withTarget.progress).toBe(39)
    expect(withTarget.target).toBe(100)

    const [cleared] = combineAchievements(
      response([item({ key: "hundred-ac", progress: 0, target: null })]),
    )
    expect(cleared.progress).toBeNull()
    expect(cleared.target).toBeNull()
  })

  it("已解锁展示解锁时间，且不显示进度条", () => {
    const [result] = combineAchievements(
      response([
        item({
          key: "first-ac",
          unlocked: true,
          unlocked_at: "2026-12-01T12:00:00Z",
          progress: 1,
          target: 1,
        }),
      ]),
    )
    expect(result.unlocked).toBe(true)
    expect(result.unlockedAt).toBe("2026-12-01T12:00:00Z")
    expect(result.progress).toBeNull()
  })
})

describe("filterAchievements", () => {
  it("状态/分类/稀有度取交集", () => {
    const items = [
      wall({ id: "a", category: "TOTAL", rarity: "common", unlocked: true }),
      wall({ id: "b", category: "TIME", rarity: "rare" }),
      wall({ id: "c", category: "TOTAL", rarity: "rare" }),
    ]
    expect(filterAchievements(items, "TOTAL", "ALL", "ALL").map((entry) => entry.id)).toEqual([
      "a",
      "c",
    ])
    expect(filterAchievements(items, "ALL", "LOCKED", "ALL").map((entry) => entry.id)).toEqual([
      "b",
      "c",
    ])
    expect(filterAchievements(items, "ALL", "ALL", "rare").map((entry) => entry.id)).toEqual([
      "b",
      "c",
    ])
  })

  it("隐藏未解锁卡只参与「全部」分类与「全部」稀有度，进入「未解锁」", () => {
    const hidden = wall({ id: "h", hidden: true, category: null, rarity: null })
    expect(filterAchievements([hidden], "ALL", "ALL", "ALL")).toHaveLength(1)
    expect(filterAchievements([hidden], "ALL", "LOCKED", "ALL")).toHaveLength(1)
    expect(filterAchievements([hidden], "ALL", "UNLOCKED", "ALL")).toHaveLength(0)
    expect(filterAchievements([hidden], "TOTAL", "ALL", "ALL")).toHaveLength(0)
    expect(filterAchievements([hidden], "ALL", "ALL", "rare")).toHaveLength(0)
  })
})

describe("sortAchievements", () => {
  const unlockedOld = wall({
    id: "old",
    catalogIndex: 2,
    unlocked: true,
    unlockedAt: "2026-01-01T00:00:00Z",
  })
  const unlockedNew = wall({
    id: "new",
    catalogIndex: 1,
    unlocked: true,
    unlockedAt: "2026-06-01T00:00:00Z",
  })
  const lockedVisible = wall({ id: "locked", catalogIndex: 0 })
  const hidden = wall({ id: "hidden", catalogIndex: 3, hidden: true, category: null, rarity: null })
  const legendary = wall({ id: "legend", catalogIndex: 4, rarity: "legendary" })

  it("RECENT：已解锁按时间降序 → 可见未解锁 → 隐藏卡", () => {
    const sorted = sortAchievements(
      [lockedVisible, hidden, unlockedOld, unlockedNew],
      "RECENT",
    ).map((entry) => entry.id)
    expect(sorted).toEqual(["new", "old", "locked", "hidden"])
  })

  it("CATALOG：按目录顺序", () => {
    const sorted = sortAchievements([legendary, lockedVisible, unlockedNew], "CATALOG").map(
      (entry) => entry.id,
    )
    expect(sorted).toEqual(["locked", "new", "legend"])
  })

  it("RARITY：高稀有度在前，隐藏卡恒在末尾", () => {
    const sorted = sortAchievements(
      [wall({ id: "c", rarity: "common" }), legendary, hidden],
      "RARITY",
    ).map((entry) => entry.id)
    expect(sorted).toEqual(["legend", "c", "hidden"])
  })
})
