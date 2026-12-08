/**
 * 主题选择唯一真相源（v11 换皮，2026-12-04）。
 *
 * 三套主题：light（白天）/ dark（夜间）/ jufe（酱菜红，暖白 + 江财红强调）。
 * 用户可选四档：system（跟随系统）/ light / dark / jufe；localStorage key 仍是 `theme`。
 *
 * 老值兼容（避免老用户浏览器里的旧值把页面变成无样式）：
 * - nordic → dark
 * - github → light
 * - 品牌更名前的老主题 key → jufe（仅此处保留旧字母，用于迁移老 localStorage）
 * - sakura（樱花粉，已删）不做主题映射，直接回落 light
 * - 其他未知值 → system
 */

export type ThemeChoice = "system" | "light" | "dark" | "jufe"
export type ResolvedTheme = "light" | "dark" | "jufe"

export const THEME_STORAGE_KEY = "theme"

/** 侧栏底部主题切换器四档（顺序与 demo 一致） */
export const THEME_CHOICES: { key: ThemeChoice; label: string }[] = [
  { key: "system", label: "系统" },
  { key: "light", label: "白天" },
  { key: "dark", label: "夜间" },
  { key: "jufe", label: "酱菜红" },
]

/** 旧主题名 → 新四档（nordic / github 两个别名 + 品牌更名前的老 key；sakura 单独回落） */
const LEGACY_THEME_MAP: Record<string, ThemeChoice> = {
  nordic: "dark",
  github: "light",
  jxufe: "jufe",
}

const VALID_CHOICES: ReadonlySet<string> = new Set(THEME_CHOICES.map((item) => item.key))

/**
 * 把任意存储值归一成四档之一。
 * 纯函数，便于单测；不读写 localStorage、不碰 DOM。
 */
export const normalizeThemeChoice = (raw: unknown): ThemeChoice => {
  if (typeof raw !== "string") return "system"
  const value = raw.trim()
  if (VALID_CHOICES.has(value)) return value as ThemeChoice
  if (LEGACY_THEME_MAP[value]) return LEGACY_THEME_MAP[value]
  // 樱花粉已删：不映射到其他主题，直接按白天渲染
  if (value === "sakura") return "light"
  return "system"
}

/** 四档选择 + 系统偏好 → 实际渲染主题 */
export const resolveTheme = (choice: ThemeChoice, prefersDark: boolean): ResolvedTheme => {
  if (choice === "system") return prefersDark ? "dark" : "light"
  return choice
}

/** 从 `Storage` 读取用户选择（默认 localStorage；测试可传内存实现） */
export const readStoredThemeChoice = (storage?: Pick<Storage, "getItem"> | null): ThemeChoice => {
  try {
    const target = storage ?? (typeof localStorage === "undefined" ? null : localStorage)
    return normalizeThemeChoice(target?.getItem(THEME_STORAGE_KEY))
  } catch {
    return "system"
  }
}

/** 写入用户选择；隐私模式下 storage 抛错也不能影响页面主题 */
export const writeStoredThemeChoice = (
  choice: ThemeChoice,
  storage?: Pick<Storage, "setItem"> | null,
): void => {
  try {
    const target = storage ?? (typeof localStorage === "undefined" ? null : localStorage)
    target?.setItem(THEME_STORAGE_KEY, choice)
  } catch {
    /* 忽略：主题仍按当前选择即时生效 */
  }
}

/** 当前系统是否偏好深色（不支持 matchMedia 的环境按浅色处理） */
export const systemPrefersDark = (): boolean => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false
  return window.matchMedia("(prefers-color-scheme: dark)").matches
}

/** 把四档选择落到 <html data-theme>，返回实际渲染主题 */
export const applyTheme = (
  choice: ThemeChoice,
  root: Pick<HTMLElement, "setAttribute"> = document.documentElement,
): ResolvedTheme => {
  const resolved = resolveTheme(choice, systemPrefersDark())
  root.setAttribute("data-theme", resolved)
  return resolved
}

/**
 * 系统主题变化监听（只在 choice === "system" 时使用）。
 * 返回取消函数，组件卸载时调用。
 */
export const watchSystemTheme = (onChange: () => void): (() => void) => {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return () => {}
  const query = window.matchMedia("(prefers-color-scheme: dark)")
  const handler = () => onChange()
  if (typeof query.addEventListener === "function") {
    query.addEventListener("change", handler)
    return () => query.removeEventListener("change", handler)
  }
  // 老浏览器兜底
  query.addListener(handler)
  return () => query.removeListener(handler)
}
