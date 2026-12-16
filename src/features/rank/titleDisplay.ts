/** 称号展示偏好：徽章 / 称号（二选一），保存在本机浏览器。 */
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
