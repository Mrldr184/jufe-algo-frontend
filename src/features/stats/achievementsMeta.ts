/**
 * 成就展示元数据（前端唯一配置）。
 *
 * - 只收录**公开成就**（hidden=false）的展示字段；隐藏成就的 key/名称/条件/稀有度
 *   不进入前端包，未解锁时一律显示「???」，避免主动泄题。
 * - 进度、解锁状态、解锁时间、来源一律来自后端 `/api/achievements`，本文件不计算。
 * - 分类与稀有度是静态策展，同一成就对所有用户同档；文案与后端《成就规则目录》 对齐。
 */
export type AchievementCategory = "TOTAL" | "TIME" | "SITE" | "TEAM" | "ACCOUNT"
export type AchievementRarity = "common" | "uncommon" | "rare" | "legendary"

export interface AchievementMeta {
  key: string
  name: string
  description: string
  category: AchievementCategory
  rarity: AchievementRarity
}

export const CATEGORY_LABEL: Record<AchievementCategory, string> = {
  TOTAL: "总量",
  TIME: "时序",
  SITE: "全站",
  TEAM: "团队",
  ACCOUNT: "账号",
}

export const RARITY_LABEL: Record<AchievementRarity, string> = {
  common: "初白",
  uncommon: "粉蕾",
  rare: "山红",
  legendary: "金叶",
}

/** 公开成就展示元数据（34 条；14 条隐藏项不在前端包内，合计 48 条）。 */
export const PUBLIC_ACHIEVEMENT_META: AchievementMeta[] = [
  /* ---- 总量 6 ---- */
  {
    key: "first-ac",
    name: "Hello AC",
    description: "累计通过 1 道题",
    category: "TOTAL",
    rarity: "common",
  },
  {
    key: "ten-ac",
    name: "AC 小登",
    description: "累计通过 10 道题",
    category: "TOTAL",
    rarity: "common",
  },
  {
    key: "hundred-ac",
    name: "百题斩",
    description: "累计通过 100 道题",
    category: "TOTAL",
    rarity: "uncommon",
  },
  {
    key: "thousand-ac",
    name: "千题修罗",
    description: "累计通过 1000 道题",
    category: "TOTAL",
    rarity: "legendary",
  },
  {
    key: "oj-wanderer",
    name: "OJ 流浪汉",
    description: "在 3 个以上平台通过过题",
    category: "TOTAL",
    rarity: "uncommon",
  },
  {
    key: "cross-server",
    name: "跨服作战",
    description: "在 5 个以上平台通过过题",
    category: "TOTAL",
    rarity: "rare",
  },

  /* ---- 时序 20 ---- */
  {
    key: "wa-until-dawn",
    name: "WA 到天亮",
    description: "同一道题错 10 次后最终通过",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "penalty-sitter",
    name: "罚坐选手",
    description: "同一道题首次提交到通过超过 24 小时",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "red-temperature",
    name: "红温战士",
    description: "30 分钟内对同一道题提交至少 8 次",
    category: "TIME",
    rarity: "common",
  },
  {
    key: "rush-wa",
    name: "急急急急急",
    description: "任意 5 分钟内错 10 次",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "compiler-victim",
    name: "编译器受害者",
    description: "累计编译错误 10 次",
    category: "TIME",
    rarity: "common",
  },
  {
    key: "hands-on",
    name: "手感来了",
    description: "1 小时内通过 5 道题",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "sus-opened",
    name: "疑似开了",
    description: "连续通过 15 次",
    category: "TIME",
    rarity: "rare",
  },
  {
    key: "hands-off",
    name: "手感没了",
    description: "1 小时内错 8 次",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "sus-cannot",
    name: "疑似不会",
    description: "连续错 15 次",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "seven-day-practice",
    name: "七日修行",
    description: "连续 7 天每天都有通过",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "monthly-ascetic",
    name: "月度苦行僧",
    description: "连续 30 天每天都有提交",
    category: "TIME",
    rarity: "rare",
  },
  {
    key: "streak-rehab",
    name: "断签复健",
    description: "连续 14 天没有提交后再次通过",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "retirement-edge",
    name: "退役边缘",
    description: "连续 30 天没有通过后再次通过",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "three-days-fishing",
    name: "三天打鱼",
    description: "一个月内提交 10 天，但最长连续不超过 2 天",
    category: "TIME",
    rarity: "common",
  },
  {
    key: "daily-small-burst",
    name: "单日小爆发",
    description: "单日通过 5 道题",
    category: "TIME",
    rarity: "common",
  },
  {
    key: "daily-board-sweep",
    name: "单日屠榜",
    description: "单日通过 20 道题",
    category: "TIME",
    rarity: "rare",
  },
  {
    key: "daily-redline",
    name: "单日红温",
    description: "单日错 20 次",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "problem-marathon",
    name: "刷题马拉松",
    description: "单日提交 50 次",
    category: "TIME",
    rarity: "uncommon",
  },
  {
    key: "high-intensity-training",
    name: "高强度训练",
    description: "连续 3 天每天提交 20 次",
    category: "TIME",
    rarity: "rare",
  },
  {
    key: "midnight-judge",
    name: "凌晨判官",
    description: "零点到五点之间累计提交 100 次",
    category: "TIME",
    rarity: "rare",
  },

  /* ---- 全站 6 ---- */
  {
    key: "volume-king-trainee",
    name: "卷王预备役",
    description: "总提交数超过全站 80% 的用户",
    category: "SITE",
    rarity: "uncommon",
  },
  {
    key: "reckless-submitter",
    name: "莽夫型选手",
    description: "提交数超过全站 80%，但通过率低于中位数",
    category: "SITE",
    rarity: "uncommon",
  },
  {
    key: "quiet-master",
    name: "低调高手",
    description: "通过率超过全站 90%，但提交数低于中位数",
    category: "SITE",
    rarity: "rare",
  },
  {
    key: "site-redest-day",
    name: "全站第一红",
    description: "单日错误数全站第一",
    category: "SITE",
    rarity: "legendary",
  },
  {
    key: "today-volume-king",
    name: "今日卷王",
    description: "今日提交数全站第一",
    category: "SITE",
    rarity: "legendary",
  },
  {
    key: "off-peak-master",
    name: "错峰高手",
    description: "提交时间分布与全站平均差异前 5%",
    category: "SITE",
    rarity: "rare",
  },

  /* ---- 团队 2 ---- */
  {
    key: "solo-carry-double-pit",
    name: "一人牵俩狗",
    description: "团队内个人通过数占团队 70% 以上",
    category: "TEAM",
    rarity: "rare",
  },
  {
    key: "little-jail-bro",
    name: "小牢弟",
    description: "团队内个人错误数占团队 70% 以上",
    category: "TEAM",
    rarity: "uncommon",
  },
]

/** key → 元数据，便于 O(1) 查。 */
export const PUBLIC_META_BY_KEY = new Map(PUBLIC_ACHIEVEMENT_META.map((meta) => [meta.key, meta]))

export const CATEGORY_OPTIONS: Array<{ value: "ALL" | AchievementCategory; label: string }> = [
  { value: "ALL", label: "全部" },
  { value: "TOTAL", label: "总量" },
  { value: "TIME", label: "时序" },
  { value: "SITE", label: "全站" },
  { value: "TEAM", label: "团队" },
  { value: "ACCOUNT", label: "账号" },
]

export const STATUS_OPTIONS: Array<{ value: "ALL" | "UNLOCKED" | "LOCKED"; label: string }> = [
  { value: "ALL", label: "全部" },
  { value: "UNLOCKED", label: "已解锁" },
  { value: "LOCKED", label: "未解锁" },
]

export const RARITY_OPTIONS: Array<{ value: "ALL" | AchievementRarity; label: string }> = [
  { value: "ALL", label: "全部稀有度" },
  { value: "common", label: "初白" },
  { value: "uncommon", label: "粉蕾" },
  { value: "rare", label: "山红" },
  { value: "legendary", label: "金叶" },
]
