/**
 * F04/F09：三主题与 v11 基线校验。
 * - 主题纯函数：四档归一、旧值兼容、解析到 light/dark/jufe
 * - 设计系统 token：主题 CSS 必须定义三套与关键变量（v11 基线回归守卫）
 */
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import {
  THEME_CHOICES,
  normalizeThemeChoice,
  resolveTheme,
  readStoredThemeChoice,
  writeStoredThemeChoice,
  THEME_STORAGE_KEY,
} from "@/shared/utils/theme"

const here = dirname(fileURLToPath(import.meta.url))
const themeCss = readFileSync(resolve(here, "../../../assets/css/theme.css"), "utf8")
const designCss = readFileSync(resolve(here, "../../../assets/css/design-system.css"), "utf8")

describe("三主题（F04/F09）", () => {
  it("四档选择齐全：system/light/dark/jufe", () => {
    expect(THEME_CHOICES.map((item) => item.key)).toEqual(["system", "light", "dark", "jufe"])
  })

  it("非法值与旧值归一：nordic→dark、github→light、jxufe→jufe、sakura→light", () => {
    expect(normalizeThemeChoice("nordic")).toBe("dark")
    expect(normalizeThemeChoice("github")).toBe("light")
    expect(normalizeThemeChoice("jxufe")).toBe("jufe")
    expect(normalizeThemeChoice("sakura")).toBe("light")
    expect(normalizeThemeChoice("bogus")).toBe("system")
  })

  it("system 跟随系统偏好解析", () => {
    expect(resolveTheme("system", true)).toBe("dark")
    expect(resolveTheme("system", false)).toBe("light")
    expect(resolveTheme("jufe", true)).toBe("jufe")
  })

  it("读写 localStorage 走统一 key", () => {
    const store = new Map<string, string>()
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    }
    writeStoredThemeChoice("jufe", storage)
    expect(store.get(THEME_STORAGE_KEY)).toBe("jufe")
    expect(readStoredThemeChoice(storage)).toBe("jufe")
  })

  it("theme.css 定义三套主题选择器", () => {
    expect(themeCss).toMatch(/html\[data-theme="light"\]/)
    expect(themeCss).toMatch(/html\[data-theme="dark"\]/)
    expect(themeCss).toMatch(/html\[data-theme="jufe"\]/)
  })

  it("v11 关键 token 存在（颜色/圆角/字重/间距/断点变量）", () => {
    for (const token of [
      "--bg",
      "--card",
      "--ink",
      "--accent",
      "--primary",
      "--ok",
      "--bad",
      "--warn",
      "--line",
      "--r-card",
      "--fw-body",
      "--fw-medium",
      "--fw-bold",
      "--fw-num",
    ]) {
      expect(themeCss).toContain(token + ":")
    }
  })

  it("design-system.css 含五态/卡片/表格基础类（v11 基线）", () => {
    for (const cls of [".card", ".card-h", ".card-t", ".num", ".hide-1200", ".hide-640"]) {
      expect(designCss).toContain(cls)
    }
  })
})
