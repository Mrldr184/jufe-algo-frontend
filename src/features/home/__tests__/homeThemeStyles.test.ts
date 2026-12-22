/** 首页六卡：真实悬停/聚焦变换、扫光与顶部光条走主题 token，并尊重减少动态偏好。 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(resolve(process.cwd(), "src/assets/css/design-system.css"), "utf8")
const homeBlock = css.slice(
  css.indexOf(".home-stat-grid {"),
  css.indexOf("/* ---- 首页排行榜简易窗口 ---- */"),
)
const compact = homeBlock.replace(/\s+/g, " ")
const allCss = css.replace(/\s+/g, " ")

describe("首页六卡悬停变换", () => {
  it("hover 与 focus-visible 共用透视、上浮、轻微缩放和翻转的真实 transform", () => {
    expect(compact).toMatch(
      /\.home-stat:hover,\s*\.home-stat:focus-visible\s*\{[^}]*transform:\s*perspective\(1000px\)\s+translateY\(-4px\)\s+scale\(1\.01\)\s+rotateX\(8deg\)/,
    )
    expect(compact).toMatch(
      /\.home-stat:hover,\s*\.home-stat:focus-visible\s*\{[^}]*border-color:\s*var\(--accent\)/,
    )
    expect(compact).toMatch(
      /\.home-stat:hover,\s*\.home-stat:focus-visible\s*\{[^}]*background:\s*color-mix\(in srgb,\s*var\(--accent\) 7%,\s*var\(--card\)\)/,
    )
  })

  it("顶部光条与扫光高光在 hover/focus 时出现，颜色只走主题变量", () => {
    expect(compact).toMatch(
      /\.home-stat::before\s*\{[^}]*background:\s*linear-gradient\([^)]*var\(--accent\)/,
    )
    expect(compact).toMatch(
      /\.home-stat:hover::before,\s*\.home-stat:focus-visible::before\s*\{[^}]*opacity:\s*1/,
    )
    expect(compact).toMatch(/\.home-stat::after\s*\{[^}]*background-size:[^}]*background-position:/)
    expect(compact).toMatch(
      /\.home-stat:hover::after,\s*\.home-stat:focus-visible::after\s*\{[^}]*opacity:\s*1[^}]*background-position:/,
    )
    expect(homeBlock).not.toMatch(/(?:color|background|border-color):\s*#[0-9a-fA-F]{3,8}/)
  })

  it("键盘 focus-visible 有焦点环", () => {
    expect(compact).toMatch(/\.home-stat:focus-visible\s*\{[^}]*box-shadow:\s*var\(--focus-ring\)/)
  })

  it("减少动态偏好下取消位移、透视与扫光，但保留颜色反馈", () => {
    const reduce = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".home-stat:hover")),
    )
    expect(reduce).toContain(".home-stat:hover")
    expect(reduce).toContain(".home-stat:focus-visible")
    expect(reduce).toContain("transform: none")
    expect(reduce).toContain("transition: none")
    expect(reduce).toMatch(/\.home-stat::after\s*\{[^}]*display:\s*none/)
    expect(compact).toMatch(
      /\.home-stat:hover,\s*\.home-stat:focus-visible\s*\{[^}]*border-color:\s*var\(--accent\)/,
    )
  })

  it("六列只给宽屏：基础三列、1200 起六列、640 两列、480 一列", () => {
    expect(allCss).toMatch(
      /\.home-stat-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    )
    expect(allCss).toMatch(
      /@media \(min-width: 1200px\)\s*\{\s*\.home-stat-grid\s*\{\s*grid-template-columns:\s*repeat\(6,\s*minmax\(0,\s*1fr\)\)/,
    )
    expect(allCss).toMatch(
      /@media \(max-width: 640px\)\s*\{\s*\.home-stat-grid\s*\{[^}]*grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/,
    )
    expect(allCss).toMatch(
      /@media \(max-width: 480px\)\s*\{\s*\.home-stat-grid\s*\{\s*grid-template-columns:\s*minmax\(0,\s*1fr\)/,
    )
    expect(allCss).not.toMatch(/@media \(max-width: 1024px\)\s*\{\s*\.home-stat-grid/)
  })
})
