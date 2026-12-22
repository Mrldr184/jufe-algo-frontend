/** 六卡悬停变色走主题变量，键盘 focus-visible 有焦点环，且不用位移/缩放避免抖动。 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const css = readFileSync(resolve(process.cwd(), "src/assets/css/design-system.css"), "utf8")

describe("首页数据卡主题样式", () => {
  it("hover 与 focus-visible 都换主题强调色，不靠写死色值", () => {
    expect(css).toMatch(/\.home-stat:hover,\s*\.home-stat:focus-visible\s*\{[^}]*var\(--accent\)/)
    expect(css).toMatch(/\.home-stat:focus-visible\s*\{[^}]*var\(--focus-ring\)/)
    expect(css).toMatch(
      /\.home-stat:hover \.home-stat-value,\s*\.home-stat:focus-visible \.home-stat-value\s*\{[^}]*var\(--accent\)/,
    )
  })

  it("悬停只改颜色/光泽且遵循减少动态偏好，不变形不抖动", () => {
    const start = css.indexOf(".home-stat {")
    const end = css.indexOf(".home-stat > *")
    const block = css.slice(start, end)
    expect(block).not.toContain("transform")
    expect(block).not.toContain("translate")
    expect(css).toContain("@media (prefers-reduced-motion: reduce)")
  })
})
