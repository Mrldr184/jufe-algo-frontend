/**
 * 三主题文字对比度护栏（WCAG AA，普通文字 ≥4.5:1）。
 *
 * 为什么用单测而不是只靠 axe：
 * - 本机沙箱跑不了真实浏览器（Playwright spawn EPERM），axe 只在 CI 跑；
 * - token 是设计系统的最小单元，把「文字 token × 常见底色」在单测里穷举，改色值立刻红；
 * - 计算口径：theme.css 的 oklch()/hex → sRGB → WCAG 相对亮度（与浏览器一致）。
 */
import { describe, expect, it } from "vitest"
import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const themeCss = readFileSync(resolve(here, "../../../assets/css/theme.css"), "utf8")
const mainTs = readFileSync(resolve(here, "../../../main.ts"), "utf8")

type Rgb = [number, number, number]

const clamp01 = (value: number): number => Math.max(0, Math.min(1, value))

/** OKLCH → 线性 sRGB → sRGB（与 CSS Color 4 公式一致，省略色域裁剪的极小误差） */
const oklchToSrgb = (lightness: number, chroma: number, hueDeg: number): Rgb => {
  const h = (hueDeg * Math.PI) / 180
  const a = chroma * Math.cos(h)
  const b = chroma * Math.sin(h)
  const lPrime = lightness + 0.3963377774 * a + 0.2158037573 * b
  const mPrime = lightness - 0.1055613458 * a - 0.0638541728 * b
  const sPrime = lightness - 0.0894841775 * a - 1.291485548 * b
  const l = lPrime ** 3
  const m = mPrime ** 3
  const s = sPrime ** 3
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ] as Rgb
  const encode = (value: number): number => {
    const x = clamp01(value)
    return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
  }
  return [encode(linear[0]), encode(linear[1]), encode(linear[2])]
}

const hexToRgb = (raw: string): Rgb => {
  const hex = raw.replace("#", "")
  return [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255) as Rgb
}

const relativeLuminance = (rgb: Rgb): number => {
  const [r, g, b] = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  ) as Rgb
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (foreground: Rgb, background: Rgb): number => {
  const a = relativeLuminance(foreground)
  const b = relativeLuminance(background)
  const [high, low] = a >= b ? [a, b] : [b, a]
  return (high + 0.05) / (low + 0.05)
}

const blockOf = (start: string, end: string): string => {
  const from = themeCss.indexOf(start)
  expect(from, "theme.css 缺少主题选择器：" + start).toBeGreaterThanOrEqual(0)
  const to = themeCss.indexOf(end, from + start.length)
  expect(to, "theme.css 主题块未闭合：" + start).toBeGreaterThan(from)
  return themeCss.slice(from + start.length, to)
}

const THEME_BLOCKS: Record<string, string> = {
  light: blockOf(':root,\nhtml[data-theme="light"] {', '}\n\nhtml[data-theme="dark"]'),
  dark: blockOf('html[data-theme="dark"] {', '}\n\nhtml[data-theme="jufe"]'),
  jufe: blockOf('html[data-theme="jufe"] {', "}\n\n/* ===== 老变量兼容层"),
}

interface ColorValue {
  rgb: Rgb
  /** 不透明色为 1；oklch(... / a) 与 rgba(...) 会解析出 alpha */
  alpha: number
}

const colorOf = (block: string, name: string): ColorValue => {
  const match = new RegExp("--" + name + ":\\s*([^;]+);").exec(block)
  expect(match, "缺少 token --" + name).toBeTruthy()
  const value = (match?.[1] ?? "").trim()
  if (value.startsWith("#")) return { rgb: hexToRgb(value), alpha: 1 }
  const oklch = /oklch\(\s*([\d.]+)%\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/.exec(value)
  if (oklch) {
    return {
      rgb: oklchToSrgb(Number(oklch[1]) / 100, Number(oklch[2]), Number(oklch[3])),
      alpha: oklch[4] === undefined ? 1 : Number(oklch[4]),
    }
  }
  const rgba = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/.exec(
    value,
  )
  if (rgba) {
    return {
      rgb: [Number(rgba[1]) / 255, Number(rgba[2]) / 255, Number(rgba[3]) / 255],
      alpha: rgba[4] === undefined ? 1 : Number(rgba[4]),
    }
  }
  throw new Error("不支持的 token 颜色格式：" + value)
}

const tokenOf = (block: string, name: string): Rgb => colorOf(block, name).rgb

/** 半透明前景叠在底色上的实际颜色（axe 计算的是最终合成色） */
const blend = (foreground: Rgb, background: Rgb, alpha: number): Rgb =>
  foreground.map((channel, index) => channel * alpha + background[index] * (1 - alpha)) as Rgb

const TEXT_TOKENS = ["ink", "ink-2", "ink-3", "accent", "ok", "bad", "warn"]
const BACKGROUND_TOKENS = ["card", "card-2", "bg-2"]

describe("W6-05 三主题文字对比度 ≥4.5:1", () => {
  it("三主题都声明基础与视觉 token（缺 token 会让 var() 失效）", () => {
    const perTheme = [
      "bg",
      "card",
      "card-2",
      "card-3",
      "ink",
      "ink-2",
      "ink-3",
      "accent",
      "accent-line",
      "primary",
      "ok",
      "bad",
      "warn",
      "line",
      "bar-track",
      "bar-fill",
      "medal-1",
      "medal-2",
      "medal-3",
    ]
    for (const [theme, block] of Object.entries(THEME_BLOCKS)) {
      for (const token of perTheme) {
        expect(block, theme + " 缺少 --" + token).toContain("--" + token + ":")
      }
    }
    // 圆角与字重这类结构 token 在 :root 统一定义一次，三主题共用。
    for (const token of ["r-card", "fw-body", "fw-medium", "fw-bold", "fw-num"]) {
      expect(themeCss, "theme.css 缺少共享 --" + token).toContain("--" + token + ":")
    }
  })

  it("字体栈以自托管 Inter Variable 开头并按序点名中文系统字体", () => {
    const fontValue = /--font:\s*([^;]+);/.exec(THEME_BLOCKS.light as string)?.[1] ?? ""
    const ordered = [
      '"Inter Variable"',
      '"PingFang SC"',
      '"HarmonyOS Sans SC"',
      '"Microsoft YaHei UI"',
      '"Noto Sans SC"',
    ]
    let cursor = -1
    for (const name of ordered) {
      const index = fontValue.indexOf(name)
      expect(index, name + " 缺失或顺序错误").toBeGreaterThan(cursor)
      cursor = index
    }
    expect(mainTs).toContain('import "@fontsource-variable/inter/wght.css"')
  })

  for (const [theme, block] of Object.entries(THEME_BLOCKS)) {
    for (const background of BACKGROUND_TOKENS) {
      for (const text of TEXT_TOKENS) {
        it(theme + " · --" + text + " on --" + background, () => {
          const ratio = contrast(tokenOf(block, background), tokenOf(block, text))
          expect(
            Number(ratio.toFixed(2)),
            theme +
              " 主题 --" +
              text +
              " 在 --" +
              background +
              " 上只有 " +
              ratio.toFixed(2) +
              ":1",
          ).toBeGreaterThanOrEqual(4.5)
        })
      }
    }
  }

  /**
   * 语义色同时是 .st.ok/.st.bad/.st.wait/.badge.ac/.badge.wa 的文字色，
   * 背景是 10%~14% 的同色浅底，在 card-2 上对比度容易不达标。
   */
  for (const [theme, block] of Object.entries(THEME_BLOCKS)) {
    for (const background of BACKGROUND_TOKENS) {
      for (const text of ["ok", "bad", "warn"]) {
        it(theme + " · --" + text + " on --" + text + "-soft over --" + background, () => {
          const foreground = colorOf(block, text)
          const soft = colorOf(block, text + "-soft")
          const surface = blend(soft.rgb, tokenOf(block, background), soft.alpha)
          const ratio = contrast(foreground.rgb, surface)
          expect(
            Number(ratio.toFixed(2)),
            theme +
              " 主题 --" +
              text +
              " 在 " +
              text +
              "-soft/--" +
              background +
              " 上只有 " +
              ratio.toFixed(2) +
              ":1",
          ).toBeGreaterThanOrEqual(4.5)
        })
      }
    }
  }

  it("light/dark 的 ink 层级仍保持 ink < ink-2 < ink-3（对比度递减）", () => {
    for (const theme of ["light", "dark"]) {
      const block = THEME_BLOCKS[theme] as string
      const card = tokenOf(block, "card")
      const ink = contrast(tokenOf(block, "ink"), card)
      const ink2 = contrast(tokenOf(block, "ink-2"), card)
      const ink3 = contrast(tokenOf(block, "ink-3"), card)
      expect(ink).toBeGreaterThan(ink2)
      expect(ink2).toBeGreaterThan(ink3)
    }
  })
})
