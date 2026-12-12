/**
 * 称号展示偏好：用户可佩戴「徽章」或「称号」（二选一）。
 *
 * 本期存在本地浏览器（与主题偏好同层）；待后端提供用户偏好字段后改为服务端持久化。
 */
export type TitleDisplay = "badge" | "title"

const STORAGE_KEY = "jufe:title-display"
const FALLBACK: TitleDisplay = "title"

export const readTitleDisplay = (): TitleDisplay => {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    return value === "badge" || value === "title" ? value : FALLBACK
  } catch {
    return FALLBACK
  }
}

export const writeTitleDisplay = (display: TitleDisplay): void => {
  try {
    window.localStorage.setItem(STORAGE_KEY, display)
  } catch {
    // 存储不可用时只影响本次会话，不阻断页面
  }
}
