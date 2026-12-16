/**
 * 称号解锁与佩戴偏好。
 *
 * 成长称号按刷题数解锁；角色称号只对相应身份可选。
 * 佩戴偏好按用户保存在本机 localStorage，不跨设备同步。
 */
import { GROWTH_TITLES, ROLE_TITLES, isRoleKey, type TitleLike } from "./titles"

const storageKey = (userId: string): string => "jufe:" + userId + ":title-preference"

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

export const readTitlePreference = (userId: string): string | null => {
  if (!userId) return null
  try {
    return window.localStorage.getItem(storageKey(userId))
  } catch {
    return null
  }
}

export const writeTitlePreference = (userId: string, key: string | null): void => {
  if (!userId) return
  try {
    if (key) window.localStorage.setItem(storageKey(userId), key)
    else window.localStorage.removeItem(storageKey(userId))
  } catch {
    // 存储不可用时只影响本次会话，不阻断页面
  }
}

/** key → 称号；未解锁或非法返回 null（走默认逻辑）。 */
export const titleForKey = (key: string | null, role: string, score: number): TitleLike | null => {
  if (!key) return null
  return availableTitleOptions(role, score).find((option) => option.key === key)?.title ?? null
}

/**
 * 从当前页取自己的生涯已解决题数；自己不在当前页时沿用缓存，
 * 避免翻页 / 切范围后称号解锁集合回落。
 */
export const mergeCareerScore = (
  cached: number | null,
  userId: string,
  rows: readonly { user_id?: unknown; score?: unknown }[],
): number | null => {
  if (!userId) return cached
  const mine = rows.find((row) => String(row.user_id ?? "") === userId)
  if (!mine) return cached
  const score = Number(mine.score ?? 0)
  return Number.isFinite(score) ? score : cached
}
