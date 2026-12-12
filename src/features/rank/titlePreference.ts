/**
 * 佩戴称号偏好：用户只能佩戴**已解锁**的称号。
 *
 * 解锁规则：
 * - 成长称号：刷题数达到对应阈值才解锁（当前等级及以下全部可选）；
 * - 角色称号：仅管理员 / 助教 / 教师可佩戴自己的身份称号。
 * 本期用本地存储保存选择；待后端下发用户称号清单后改为服务端判定。
 */
import { GROWTH_TITLES, ROLE_TITLES, isRoleKey, type TitleLike } from "./titles"

const STORAGE_KEY = "jufe:title-preference"

export interface TitleOption {
  key: string
  title: TitleLike
}

/** 当前用户可佩戴的称号：已解锁的成长称号 + 自己的角色称号。 */
export const availableTitleOptions = (role: string, score: number): TitleOption[] => {
  const safeScore = Number.isFinite(score) ? score : 0
  const options: TitleOption[] = GROWTH_TITLES.filter((title) => safeScore >= title.threshold).map(
    (title) => ({ key: title.key, title }),
  )
  if (isRoleKey(role)) {
    options.push({ key: role, title: ROLE_TITLES[role] })
  }
  return options
}

export const readTitlePreference = (): string | null => {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export const writeTitlePreference = (key: string | null): void => {
  try {
    if (key) window.localStorage.setItem(STORAGE_KEY, key)
    else window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    // 存储不可用时只影响本次会话，不阻断页面
  }
}

/** key → 称号；未解锁或非法返回 null（走默认逻辑）。 */
export const titleForKey = (key: string | null, role: string, score: number): TitleLike | null => {
  if (!key) return null
  return availableTitleOptions(role, score).find((option) => option.key === key)?.title ?? null
}
