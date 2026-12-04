import { describe, expect, it } from "vitest"
import {
  normalizeThemeChoice,
  readStoredThemeChoice,
  resolveTheme,
  systemPrefersDark,
  THEME_STORAGE_KEY,
  writeStoredThemeChoice,
} from "@/utils/theme"

describe("theme choice 归一（三套主题 + 旧值兼容）", () => {
  it("四档合法值原样返回", () => {
    expect(normalizeThemeChoice("system")).toBe("system")
    expect(normalizeThemeChoice("light")).toBe("light")
    expect(normalizeThemeChoice("dark")).toBe("dark")
    expect(normalizeThemeChoice("jxufe")).toBe("jxufe")
  })

  it("旧主题名只保留 3 个别名", () => {
    expect(normalizeThemeChoice("nordic")).toBe("dark")
    expect(normalizeThemeChoice("github")).toBe("light")
    expect(normalizeThemeChoice("wxu-purple")).toBe("dark")
  })

  it("sakura 已删，直接回落 light", () => {
    expect(normalizeThemeChoice("sakura")).toBe("light")
  })

  it("未知值 / 空值回落 system", () => {
    expect(normalizeThemeChoice(null)).toBe("system")
    expect(normalizeThemeChoice(undefined)).toBe("system")
    expect(normalizeThemeChoice("")).toBe("system")
    expect(normalizeThemeChoice("unknown-theme")).toBe("system")
  })

  it("system 跟随系统偏好解析为 light / dark", () => {
    expect(resolveTheme("system", false)).toBe("light")
    expect(resolveTheme("system", true)).toBe("dark")
    expect(resolveTheme("jxufe", false)).toBe("jxufe")
    expect(resolveTheme("jxufe", true)).toBe("jxufe")
  })

  it("读取 / 写入使用 localStorage key theme，storage 抛错时安全兜底", () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
    }
    expect(readStoredThemeChoice(storage)).toBe("system")
    writeStoredThemeChoice("jxufe", storage)
    expect(store.get(THEME_STORAGE_KEY)).toBe("jxufe")
    expect(readStoredThemeChoice(storage)).toBe("jxufe")

    const broken = {
      getItem: () => {
        throw new Error("blocked")
      },
      setItem: () => {
        throw new Error("blocked")
      },
    }
    expect(readStoredThemeChoice(broken)).toBe("system")
    expect(() => writeStoredThemeChoice("dark", broken)).not.toThrow()
  })

  it("非浏览器环境下 systemPrefersDark 返回 false", () => {
    expect(systemPrefersDark()).toBe(false)
  })
})
