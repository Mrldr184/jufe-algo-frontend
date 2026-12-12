/**
 * 称号体系（排行榜展示用）。
 *
 * 两类称号：
 * - 成长称号（8 级）：Novice → Apprentice → Specialist → Expert → Knight → Guardian → Master → Grandmaster，
 *   阈值按刷题数（累计 AC）划分，配色对齐 Codeforces 段位色阶。
 * - 角色称号（身份）：Admin 管理员 / Assistant 助教 / Teacher 教师，按账号角色优先展示。
 *
 * 阈值按校级队伍的实际情况定档：≤100 新手，顶段 2001+ 可达。
 * 本期排行榜按 `score` 映射成长称号，**待后端在 RankingRow 下发称号字段后替换**。
 */

export type TitleTone =
  | "gray"
  | "green"
  | "cyan"
  | "blue"
  | "violet"
  | "orange"
  | "red"
  | "legendary"
  | "admin"
  | "teacher"
  | "assistant"

export type TitleIcon =
  | "sprout"
  | "sword"
  | "book"
  | "diamond"
  | "shield"
  | "star"
  | "crown"
  | "crownStar"
  | "feather"
  | "moon"

/** 称号通用展示字段（成长称号与角色称号共用）。 */
export interface TitleLike {
  name: string
  nameZh: string
  tone: TitleTone
  icon: TitleIcon
}

export interface GrowthTitle extends TitleLike {
  /** 等级（1~8） */
  level: number
  key: string
  /** 达到该称号所需刷题数（累计 AC，含下界） */
  threshold: number
}

export type RoleKey = "ADMIN" | "ASSISTANT" | "TEACHER"

export interface RoleTitle extends TitleLike {
  role: RoleKey
}

/** 最低等级称号（映射兜底，避免严格索引下的 undefined）。 */
const FIRST_TITLE: GrowthTitle = {
  level: 1,
  key: "novice",
  name: "Novice",
  nameZh: "新手（≤100 题）",
  threshold: 0,
  tone: "gray",
  icon: "sprout",
}

/** 八级成长称号：Novice → Grandmaster（按刷题数递进，顶段 2001+）。 */
export const GROWTH_TITLES: GrowthTitle[] = [
  FIRST_TITLE,
  {
    level: 2,
    key: "apprentice",
    name: "Apprentice",
    nameZh: "学徒（101–300 题）",
    threshold: 101,
    tone: "green",
    icon: "sword",
  },
  {
    level: 3,
    key: "specialist",
    name: "Specialist",
    nameZh: "专员（301–600 题）",
    threshold: 301,
    tone: "cyan",
    icon: "book",
  },
  {
    level: 4,
    key: "expert",
    name: "Expert",
    nameZh: "专家（601–900 题）",
    threshold: 601,
    tone: "blue",
    icon: "diamond",
  },
  {
    level: 5,
    key: "knight",
    name: "Knight",
    nameZh: "骑士（901–1200 题）",
    threshold: 901,
    tone: "violet",
    icon: "shield",
  },
  {
    level: 6,
    key: "guardian",
    name: "Guardian",
    nameZh: "守护者（1201–1600 题）",
    threshold: 1201,
    tone: "orange",
    icon: "star",
  },
  {
    level: 7,
    key: "master",
    name: "Master",
    nameZh: "大师（1601–2000 题）",
    threshold: 1601,
    tone: "red",
    icon: "crown",
  },
  {
    level: 8,
    key: "grandmaster",
    name: "Grandmaster",
    nameZh: "宗师（2001 题以上）",
    threshold: 2001,
    tone: "legendary",
    icon: "crownStar",
  },
]

/** 角色专属称号（身份标识，与刷题等级无关）。 */
export const ROLE_TITLES: Record<RoleKey, RoleTitle> = {
  ADMIN: { role: "ADMIN", name: "Admin", nameZh: "管理员", tone: "admin", icon: "crown" },
  ASSISTANT: {
    role: "ASSISTANT",
    name: "Assistant",
    nameZh: "助教",
    tone: "assistant",
    icon: "moon",
  },
  TEACHER: { role: "TEACHER", name: "Teacher", nameZh: "教师", tone: "teacher", icon: "feather" },
}

export const isRoleKey = (value: string): value is RoleKey =>
  value === "ADMIN" || value === "ASSISTANT" || value === "TEACHER"

/** 刷题数映射到当前最高成长称号；非法分数按 0 处理。 */
export const growthTitleForScore = (score: number): GrowthTitle => {
  const safe = Number.isFinite(score) ? score : 0
  let current = FIRST_TITLE
  for (const title of GROWTH_TITLES) {
    if (safe >= title.threshold) current = title
  }
  return current
}

/** 用户称号：管理员/助教/教师显示角色称号，学生显示成长称号。 */
export const titleForUser = (role: string, score: number): TitleLike =>
  isRoleKey(role) ? ROLE_TITLES[role] : growthTitleForScore(score)
