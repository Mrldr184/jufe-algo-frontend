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
import { PUBLIC_ACHIEVEMENT_META, type AchievementCategory } from "../achievementsMeta"
import type { AchievementItem, AchievementsResponse } from "../api"

/** 《成就规则目录》 中 hidden=true 的 key：绝不进入前端包。 */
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

/** 每个分类收录的 key：改 key 会红，跨分类互换也会红（只锁数量则看不出来）。 */
const CATEGORY_KEYS: Record<AchievementCategory, string[]> = {
  /* 总量 */
  TOTAL: ["first-ac", "ten-ac", "hundred-ac", "thousand-ac", "oj-wanderer", "cross-server"],
  /* 时序 */
  TIME: [
    "wa-until-dawn",
    "penalty-sitter",
    "red-temperature",
    "rush-wa",
    "compiler-victim",
    "hands-on",
    "sus-opened",
    "hands-off",
    "sus-cannot",
    "seven-day-practice",
    "monthly-ascetic",
    "streak-rehab",
    "retirement-edge",
    "three-days-fishing",
    "daily-small-burst",
    "daily-board-sweep",
    "daily-redline",
    "problem-marathon",
    "high-intensity-training",
    "midnight-judge",
  ],
  /* 全站 */
  SITE: [
    "volume-king-trainee",
    "reckless-submitter",
    "quiet-master",
    "site-redest-day",
    "today-volume-king",
    "off-peak-master",
  ],
  /* 团队 */
  TEAM: ["solo-carry-double-pit", "little-jail-bro"],
  /* 账号 */
  ACCOUNT: [],
}

/** 公开成就 key 全集（按目录顺序）。 */
const PUBLIC_KEYS = [
  ...CATEGORY_KEYS.TOTAL,
  ...CATEGORY_KEYS.TIME,
  ...CATEGORY_KEYS.SITE,
  ...CATEGORY_KEYS.TEAM,
]

describe("公开成就元数据", () => {
  it("公开元数据恰好是这 34 个 key，且不重复", () => {
    const keys = PUBLIC_ACHIEVEMENT_META.map((meta) => meta.key)
    expect(keys).toEqual(PUBLIC_KEYS)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it("分类归属逐个锁定：总量 / 时序 / 全站 / 团队，账号分类为空", () => {
    const keysOf = (category: AchievementCategory) =>
      PUBLIC_ACHIEVEMENT_META.filter((meta) => meta.category === category).map((meta) => meta.key)
    expect(keysOf("TOTAL")).toEqual(CATEGORY_KEYS.TOTAL)
    expect(keysOf("TIME")).toEqual(CATEGORY_KEYS.TIME)
    expect(keysOf("SITE")).toEqual(CATEGORY_KEYS.SITE)
    expect(keysOf("TEAM")).toEqual(CATEGORY_KEYS.TEAM)
    expect(keysOf("ACCOUNT")).toEqual(CATEGORY_KEYS.ACCOUNT)
  })

  it("隐藏成就的 key 不进入前端包", () => {
    const keys = new Set(PUBLIC_ACHIEVEMENT_META.map((meta) => meta.key))
    for (const hidden of HIDDEN_KEYS) {
      expect(keys.has(hidden)).toBe(false)
    }
  })
})

describe("combineAchievements 防泄露", () => {
  it("隐藏未解锁只给通用锁卡，不透出 key/名称/描述/分类/稀有度/进度/时间", () => {
    const [result, other] = combineAchievements(
      response([
        item({
          key: "first-try-soul",
          title: "一发入魂",
          description: "同一道题首提交即通过",
          hidden: true,
          unlocked: false,
        }),
        item({
          key: "zero-legend",
          title: "零的传说",
          description: "另一个隐藏条件",
          hidden: true,
        }),
      ]),
    )

    /** 占位卡的不透明语义：没有任何可推断字段。 */
    const opaque = (card: WallAchievement) => {
      expect(card.hidden).toBe(true)
      expect(card.unlocked).toBe(false)
      expect(card.category).toBeNull()
      expect(card.rarity).toBeNull()
      expect(card.progress).toBeNull()
      expect(card.target).toBeNull()
      expect(card.unlockedAt).toBeNull()
    }
    opaque(result)
    opaque(other)

    // 占位卡只给通用占位，不透出后端那一条的原文。
    expect(result.title).toBe("???")
    expect(result.description.trim().length).toBeGreaterThan(0)
    expect(other.title).toBe("???")
    expect(other.description.trim().length).toBeGreaterThan(0)

    // 两条不同的隐藏成就拿到同一张卡：文案不随条目变化，无法据此区分。
    expect(other.title).toBe(result.title)
    expect(other.description).toBe(result.description)
    expect(result.id).not.toContain("first-try-soul")
    expect(other.id).not.toContain("zero-legend")
    expect(result.id).not.toBe(other.id)
  })

  it("隐藏已解锁用后端名称展示，分类与稀有度留空", () => {
    const backendTitle = "一发入魂"
    const [result] = combineAchievements(
      response([
        item({ key: "first-try-soul", title: backendTitle, hidden: true, unlocked: true }),
      ]),
    )
    expect(result.title).toBe(backendTitle)
    expect(result.category).toBeNull()
    expect(result.rarity).toBeNull()
  })

  it("公开未解锁展示前端元数据（名称/分类/稀有度）", () => {
    const meta = PUBLIC_ACHIEVEMENT_META.find((entry) => entry.key === "hundred-ac")!
    const [result] = combineAchievements(response([item({ key: "hundred-ac" })]))
    expect(result.title).toBe(meta.name)
    expect(meta.name.trim().length).toBeGreaterThan(0)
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
