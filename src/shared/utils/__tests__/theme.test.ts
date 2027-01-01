import { describe, expect, it } from "vitest"
import {
  normalizeThemeChoice,
  readStoredThemeChoice,
  resolveTheme,
  systemPrefersDark,
  THEME_CHOICES,
  THEME_STORAGE_KEY,
  writeStoredThemeChoice,
} from "@/shared/utils/theme"

describe("theme choice 归一（三套主题 + 旧值兼容）", () => {
  it("四档选择齐全且顺序稳定", () => {
    expect(THEME_CHOICES.map((item) => item.key)).toEqual(["system", "light", "dark", "jufe"])
  })

  it("四档合法值原样返回", () => {
    expect(normalizeThemeChoice("system")).toBe("system")
    expect(normalizeThemeChoice("light")).toBe("light")
    expect(normalizeThemeChoice("dark")).toBe("dark")
    expect(normalizeThemeChoice("jufe")).toBe("jufe")
  })

  it("旧主题名只保留 2 个别名 + 品牌更名前的老 key", () => {
    expect(normalizeThemeChoice("nordic")).toBe("dark")
    expect(normalizeThemeChoice("github")).toBe("light")
    expect(normalizeThemeChoice("jxufe")).toBe("jufe")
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
    expect(resolveTheme("jufe", false)).toBe("jufe")
    expect(resolveTheme("jufe", true)).toBe("jufe")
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
    writeStoredThemeChoice("jufe", storage)
    expect(store.get(THEME_STORAGE_KEY)).toBe("jufe")
    expect(readStoredThemeChoice(storage)).toBe("jufe")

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
