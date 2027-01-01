/** 首页视觉基线：统计卡四行层级 / 双面指示器 / 叠放换面 / 标题提示；排行窗口去发光与共享徽标。 */
import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const read = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8")
const css = read("src/assets/css/design-system.css")
const motionCss = read("src/assets/css/motion-stability.css")
const statSource = read("src/features/home/dashboard/DashboardStatCard.vue")
const dashboardSource = read("src/features/home/dashboard/DashboardCard.vue")
const rankingSource = read("src/features/home/ranking/HomeRankingCard.vue")

const homeBlock = css.slice(css.indexOf("/* 5. 首页：我的数据统计"))
const compact = homeBlock.replace(/\s+/g, " ")
const allCss = css.replace(/\s+/g, " ")

const escape = (selector: string): string => selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const ruleOf = (selector: string): string => {
  const matches = Array.from(
    compact.matchAll(new RegExp(escape(selector) + "\\s*\\{([^}]*)\\}", "g")),
  )
  expect(matches.length, "缺少规则：" + selector).toBeGreaterThan(0)
  return matches.map((match) => match[1]).join(" ")
}
const mobileCss = compact.slice(compact.indexOf("@media (max-width: 640px) {"))

describe("首页统计卡四行层级与静态规格", () => {
  it("范围词 13/600 --ink-3、标签 14/600 --ink-2、数值 28/700 --ink、手机 24，无旧蓝点与独立提交小标", () => {
    const title = ruleOf(".home-stats-title")
    expect(title).toMatch(/font-size: var\(--fs-xl\)/)
    expect(title).toMatch(/line-height: var\(--lh-xl\)/)
    expect(title).toMatch(/font-weight: var\(--fw-medium\)/)
    const hint = ruleOf(".home-stats-hint")
    expect(hint).toMatch(/font-size: var\(--fs-xs\)/)
    expect(hint).toMatch(/line-height: var\(--lh-xs\)/)
    expect(hint).toMatch(/color: var\(--ink-3\)/)
    const kicker = ruleOf(".home-stat-kicker")
    expect(kicker).toMatch(/font-size: var\(--fs-xs\)/)
    expect(kicker).toMatch(/line-height: var\(--lh-xs\)/)
    expect(kicker).toMatch(/font-weight: var\(--fw-medium\)/)
    expect(kicker).toMatch(/color: var\(--ink-3\)/)
    const label = ruleOf(".home-stat-label")
    expect(label).toMatch(/font-size: var\(--fs-sm\)/)
    expect(label).toMatch(/line-height: var\(--lh-sm\)/)
    expect(label).toMatch(/font-weight: var\(--fw-medium\)/)
    expect(label).toMatch(/color: var\(--ink-2\)/)
    expect(label).toMatch(/white-space: nowrap/)
    expect(label).toMatch(/text-overflow: ellipsis/)
    const value = ruleOf(".home-stat-value")
    expect(value).toMatch(/font-size: var\(--fs-3xl\)/)
    expect(value).toMatch(/line-height: var\(--lh-3xl\)/)
    expect(value).toMatch(/font-weight: var\(--fw-bold\)/)
    expect(value).toMatch(/color: var\(--ink\)/)
    expect(value).toMatch(/font-variant-numeric: tabular-nums/)
    expect(value).toMatch(/overflow-wrap: anywhere/)
    expect(mobileCss).toMatch(
      /\.home-stat-value \{[^}]*font-size: var\(--fs-2xl\); line-height: var\(--lh-2xl\); \}/,
    )
    expect(compact).not.toMatch(/\.home-stat-kicker::before/)
    expect(homeBlock).not.toMatch(/\.home-stat-hint\b/)
  })

  it("对比行 13/600 固定 20px，占位撑底且语义色只用 --ok / --bad / --ink-3", () => {
    const foot = ruleOf(".home-stat-foot")
    expect(foot).toMatch(/height: 20px/)
    expect(foot).toMatch(/margin-top: auto/)
    expect(foot).toMatch(/font-size: var\(--fs-xs\)/)
    expect(foot).toMatch(/line-height: var\(--lh-xs\)/)
    expect(foot).toMatch(/font-weight: var\(--fw-medium\)/)
    expect(foot).toMatch(/flex-wrap: nowrap/)
    const delta = ruleOf(".home-stat-delta")
    expect(delta).toMatch(/font-weight: var\(--fw-medium\)/)
    expect(delta).toMatch(/font-variant-numeric: tabular-nums/)
    expect(compact).toMatch(/\.home-stat-delta\[data-direction="UP"\] \{ color: var\(--ok\); \}/)
    expect(compact).toMatch(/\.home-stat-delta\[data-direction="DOWN"\] \{ color: var\(--bad\); \}/)
    expect(ruleOf(".home-stat-caption")).toMatch(/color: var\(--ink-3\)/)
    expect(statSource).toContain('class="home-stat-foot"')
  })

  it("六卡等高：最小高 144（手机 128），2 / 3 / 6 列断点与 640 两列三行", () => {
    const card = ruleOf(".home-stat")
    expect(card).toMatch(/min-width: 0/)
    expect(card).toMatch(/min-height: 144px/)
    expect(mobileCss).toMatch(/\.home-stat \{[^}]*min-height: 128px/)
    expect(ruleOf(".home-stat-grid")).toMatch(
      /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/,
    )
    expect(compact).toMatch(
      /@media \(min-width: 860px\) \{ \.home-stat-grid \{ grid-template-columns: repeat\(3, minmax\(0, 1fr\)\); \} \}/,
    )
    expect(compact).toMatch(
      /@media \(min-width: 1200px\) \{ \.home-stat-grid \{ grid-template-columns: repeat\(6, minmax\(0, 1fr\)\); \} \}/,
    )
    expect(mobileCss).toMatch(
      /^@media \(max-width: 640px\) \{ \.home-stat-grid \{ grid-template-columns: repeat\(2, minmax\(0, 1fr\)\); gap: var\(--sp-3\); \}/,
    )
    expect(compact).not.toMatch(/@media \(max-width: 480px\) \{[^}]*\.home-stat-grid/)
  })
})

describe("首页统计卡交互与动效基线", () => {
  it("悬停只换边框 --accent-line，不变形、无 3D、无发光、无扫光、无阴影暴涨", () => {
    const card = ruleOf(".home-stat")
    expect(card).toMatch(/border: 1px solid var\(--line\)/)
    expect(card).toMatch(/background: var\(--card\)/)
    expect(card).toMatch(/transition: border-color 120ms ease-out/)
    expect(card).not.toMatch(/transform|perspective|filter/)
    expect(compact).toMatch(
      /\.home-stat\[data-showing\]:hover, \.home-stat\[data-showing\]:focus-visible \{ border-color: var\(--accent-line\); \}/,
    )
    expect(compact).not.toMatch(/\.home-stat:hover[^{]*\{[^}]*background/)
    expect(compact).not.toMatch(/\.home-stat:hover[^{]*\{[^}]*color:/)
    expect(compact).not.toMatch(/\.home-stat::before|\.home-stat::after/)
    expect(compact).not.toMatch(/perspective\(|rotateX\(|rotateY\(|translateY\(|scale\(1\./)
    expect(compact).not.toMatch(/gradient\(/)
    expect(compact).not.toMatch(/box-shadow:\s*0 \d+px \d+px/)
    const focus = ruleOf(".home-stat:focus-visible")
    expect(focus).toMatch(/outline: none/)
    expect(focus).toMatch(/box-shadow: var\(--focus-ring\)/)
    expect(homeBlock).not.toMatch(/(?:color|background|border-color):\s*#[0-9a-fA-F]{3,8}/)
  })

  it("双面指示器约 76×24：轨道 --card-2，滑块 --card + 1px --line，120ms 同缓动滑动", () => {
    const track = ruleOf(".home-stat-switch")
    expect(track).toMatch(/width: 76px/)
    expect(track).toMatch(/height: 24px/)
    expect(track).toMatch(/background: var\(--card-2\)/)
    expect(track).toMatch(/border-radius: var\(--r-pill\)/)
    const thumb = ruleOf(".home-stat-switch-thumb")
    expect(thumb).toMatch(/border: 1px solid var\(--line\)/)
    expect(thumb).toMatch(/background: var\(--card\)/)
    expect(thumb).toMatch(/transition: transform 120ms cubic-bezier\(0.2, 0, 0, 1\)/)
    expect(compact).toMatch(
      /\.home-stat\[data-showing="submits"\] \.home-stat-switch-thumb \{ transform: translateX\(100%\); \}/,
    )
    const opt = ruleOf(".home-stat-switch-opt")
    expect(opt).toMatch(/font-size: var\(--fs-2xs\)/)
    expect(opt).toMatch(/color: var\(--ink-3\)/)
    expect(compact).toMatch(/\.home-stat-switch-opt\[data-on="true"\] \{ color: var\(--ink\); \}/)
    expect(statSource).toMatch(/v-if="switchable"[\s\S]*?class="home-stat-switch"/)
    expect(statSource).toContain(">AC</span>")
    expect((statSource.match(/class="home-stat-switch-opt"/g) ?? []).length).toBe(2)
  })

  it("两面同格叠放只切 opacity / visibility，旧 testid 只挂在当前面", () => {
    const body = ruleOf(".home-stat-body")
    expect(body).toMatch(/display: grid/)
    expect(body).toMatch(/grid-template-columns: minmax\(0, 1fr\)/)
    const face = ruleOf(".home-stat-face")
    expect(face).toMatch(/grid-area: 1 \/ 1/)
    expect(face).toMatch(/opacity: 0/)
    expect(face).toMatch(/visibility: hidden/)
    expect(face).toMatch(/opacity 120ms cubic-bezier\(0\.2, 0, 0, 1\)/)
    expect(face).toMatch(/visibility 0s linear 120ms/)
    expect(compact).toMatch(
      /\.home-stat-face\[data-active="true"\] \{ opacity: 1; visibility: visible; transition: opacity 120ms cubic-bezier\(0\.2, 0, 0, 1\), visibility 0s linear 0s; \}/,
    )
    expect(compact).toContain(".home-stat-head, .home-stat-face { pointer-events: none; }")
    expect(compact).toMatch(
      /\.home-stat-face\[data-active="true"\] \.home-stat-foot \{ pointer-events: auto; \}/,
    )
    expect(statSource).toContain(':data-testid="face.active ? item.testId : undefined"')
    expect(statSource).toContain(
      ":data-testid=\"face.active ? item.testId + '-delta' : undefined\"",
    )
  })

  it("标题行右侧弱提示按 hover 能力切换文案，旧后端不显示", () => {
    expect(compact).toMatch(/\.home-stats-hint-touch \{ display: none; \}/)
    expect(compact).toMatch(
      /@media \(hover: none\) \{ \.home-stats-hint-hover \{ display: none; \} \.home-stats-hint-touch \{ display: inline; \} \}/,
    )
    expect(dashboardSource).toContain('class="home-stats-hint-hover"')
    expect(dashboardSource).toContain('class="home-stats-hint-touch"')
    expect(dashboardSource).toContain('data-testid="home-stats-hint"')
    expect(dashboardSource).toContain("hasSwitchable")
  })

  it("减少动态由全局 motion-stability 兜底：过渡/动画即时完成，颜色与可见性反馈保留", () => {
    expect(motionCss).toContain("@media (prefers-reduced-motion: reduce)")
    expect(motionCss).toContain("transition-duration: 0.001ms !important;")
    expect(motionCss).toContain("transition-delay: 0s !important;")
    expect(motionCss).toContain("animation-duration: 0.001ms !important;")
    expect(motionCss).toContain("scroll-behavior: auto !important;")
    expect(homeBlock).not.toContain("@media (prefers-reduced-motion")
  })

  it("旧按钮兼容层的 reset 不命中 home-stat 语义按钮", () => {
    expect(css).not.toMatch(/(^|\n)\[role="button"\],/)
    expect(css).not.toMatch(/(^|\n)\[role="button"\]:hover,/)
    expect(allCss).toContain('[role="button"]:not(.home-stat),')
    expect(allCss).toContain('[role="button"]:not(.home-stat):hover,')
  })
})

describe("首页排行榜窗口：安静的计分板", () => {
  it("去掉顶部发光、彩色强边与行底着色；前三名只给名次用奖牌色", () => {
    expect(homeBlock).not.toContain(".home-rank-card::before")
    expect(homeBlock).not.toContain(".home-rank-card::after")
    expect(compact).not.toMatch(/\.home-rank-card \{/)
    expect(homeBlock).not.toContain("color-mix(in srgb, var(--accent)")
    expect(compact).not.toMatch(/gradient\(/)
    for (const medal of [1, 2, 3]) {
      expect(compact).toContain(
        `.home-rank-row[data-medal="${medal}"] .rank-no { color: var(--medal-${medal}); background: color-mix(in srgb, var(--medal-${medal}) 16%, transparent); }`,
      )
    }
  })

  it("行高 40、姓名紧跟共享徽标、分数右对齐等宽；首页不加置顶条", () => {
    const row = ruleOf(".home-rank-row")
    expect(row).toMatch(/height: 40px/)
    expect(row).toMatch(/gap: var\(--sp-2\)/)
    expect(row).toMatch(/transition: background-color 80ms ease/)
    expect(compact).toMatch(
      /\.home-rank-row:hover, \.home-rank-row:focus-visible \{ background: var\(--card-2\); color: var\(--ink\); outline: none; \}/,
    )
    const rankNo = ruleOf(".home-rank-row .rank-no")
    expect(rankNo).toMatch(/width: 24px/)
    expect(rankNo).toMatch(/height: 24px/)
    const who = ruleOf(".home-rank-who")
    expect(who).toMatch(/display: flex/)
    expect(who).toMatch(/flex: 1/)
    expect(who).toMatch(/gap: var\(--sp-2\)/)
    expect(who).toMatch(/min-width: 0/)
    const score = ruleOf(".home-rank-row .rank-ac")
    expect(score).toMatch(/margin-left: auto/)
    expect(score).toMatch(/min-width: 44px/)
    expect(score).toMatch(/font-size: var\(--fs-sm\)/)
    expect(score).toMatch(/font-weight: var\(--fw-medium\)/)
    expect(score).toMatch(/font-variant-numeric: tabular-nums/)
    expect(score).toMatch(/text-align: right/)
    expect(rankingSource).toContain('import MeBadge from "@/shared/ui/MeBadge.vue"')
    expect(rankingSource).toContain('<MeBadge v-if="row.isMe" />')
    expect(rankingSource).not.toMatch(/class="me-tag"/)
    expect(rankingSource).not.toContain("my-rank-bar")
    expect(rankingSource).not.toMatch(/my-rank/)
    expect(rankingSource).toContain(':data-medal="row.medal ?? undefined"')
  })
})
