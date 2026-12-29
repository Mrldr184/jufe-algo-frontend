/** 首页六卡：切换只做颜色/顶部光条反馈，不做 3D 位移；布局固定并尊重减少动态偏好。 */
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

describe("首页统计卡悬停与切换样式", () => {
  it("hover / focus-visible 只改边框与底色，不再有 3D 位移、缩放、翻转或扫光位移", () => {
    expect(compact).toMatch(
      /\.home-stat:hover,\s*\.home-stat:focus-visible\s*\{[^}]*border-color:\s*var\(--accent\)/,
    )
    expect(compact).toMatch(
      /\.home-stat:hover,\s*\.home-stat:focus-visible\s*\{[^}]*background:\s*color-mix\(in srgb,\s*var\(--accent\) 7%,\s*var\(--card\)\)/,
    )
    expect(compact).not.toMatch(/perspective\(/)
    expect(compact).not.toMatch(/rotateX\(/)
    expect(compact).not.toMatch(/translateY\(/)
    expect(compact).not.toMatch(/scale\(1\./)
    expect(compact).not.toMatch(/\.home-stat::after/)
    expect(compact).not.toMatch(/background-position/)
    expect(compact).toMatch(
      /\.home-stat \{[^}]*transition:\s*background-color 0\.16s ease,\s*border-color 0\.16s ease;/,
    )
    expect(compact).not.toMatch(/\.home-stat \{[^}]*transform-/)
    expect(compact).not.toMatch(/box-shadow:\s*0 10px 24px/)
  })

  it("保留顶部光条与主题变量，focus-visible 用独立焦点环", () => {
    expect(compact).toMatch(
      /\.home-stat::before\s*\{[^}]*background:\s*linear-gradient\([^)]*var\(--accent\)/,
    )
    expect(compact).toMatch(
      /\.home-stat:hover::before,\s*\.home-stat:focus-visible::before\s*\{[^}]*opacity:\s*1/,
    )
    expect(compact).toMatch(
      /\.home-stat:focus-visible\s*\{[^}]*outline:\s*none;[^}]*box-shadow:\s*var\(--focus-ring\)/,
    )
    expect(homeBlock).not.toMatch(/(?:color|background|border-color):\s*#[0-9a-fA-F]{3,8}/)
  })

  it("换字不换几何：label 固定 min-height、footer 保底、value 可收进卡片", () => {
    expect(compact).toMatch(/\.home-stat-label\s*\{[^}]*min-height:\s*var\(--lh-sm\)/)
    expect(compact).toMatch(/\.home-stat-label\s*\{[^}]*white-space:\s*nowrap/)
    expect(compact).toMatch(/\.home-stat-foot\s*\{[^}]*min-height:\s*20px/)
    expect(compact).toMatch(/\.home-stat-foot\s*\{[^}]*flex-wrap:\s*nowrap/)
    expect(compact).toMatch(/\.home-stat\s*\{[^}]*min-width:\s*0/)
    expect(compact).toMatch(/\.home-stat-value\s*\{[^}]*overflow-wrap:\s*anywhere/)
  })

  it("提交提示常驻且为弱提示，不依赖 hover 才出现", () => {
    expect(compact).toMatch(/\.home-stat-hint\s*\{[^}]*font-size:\s*var\(--fs-2xs\)/)
    expect(compact).toMatch(/\.home-stat-hint\s*\{[^}]*color:\s*var\(--ink-2\)/)
    expect(compact).not.toMatch(/\.home-stat-hint\s*\{[^}]*opacity:\s*0/)
  })

  it("旧按钮兼容层的 !important reset 不命中 home-stat 语义按钮", () => {
    // 基础 reset 与 hover reset 都不能出现未排除 home-stat 的裸 role=button 选择器
    expect(css).not.toMatch(/(^|\n)\[role="button"\],/)
    expect(css).not.toMatch(/(^|\n)\[role="button"\]:hover,/)
    expect(allCss).toContain('[role="button"]:not(.home-stat),')
    expect(allCss).toContain('[role="button"]:not(.home-stat):hover,')
  })

  it("减少动态偏好下关闭所有过渡与位移，但保留颜色反馈", () => {
    const reduce = css.slice(
      css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".home-stat:hover")),
    )
    expect(reduce).toContain(".home-stat,")
    expect(reduce).toContain(".home-stat::before")
    expect(reduce).toContain(".home-stat-kicker")
    expect(reduce).toContain(".home-stat-value")
    expect(reduce).toContain(".home-stat-hint")
    expect(reduce).toContain("transition: none")
    expect(reduce).toContain("transform: none")
    expect(reduce).not.toContain("::after")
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
