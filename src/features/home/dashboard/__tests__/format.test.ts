/** 六卡模型与对比文案边界：0 基准 / null / 非有限数 / 负零；AC 与提交共用同一 formatter。 */
import { describe, expect, it } from "vitest"
import {
  availabilityNoteOf,
  buildDashboardCards,
  comparisonViewOf,
  dashboardAriaLabel,
} from "../format"
import type { DashboardMetrics, MetricComparison } from "../api"

const comparison = (
  current: number | null,
  previous: number | null,
  delta: number | null,
  deltaPercent: number | null,
  direction: MetricComparison["direction"] = "UP",
): MetricComparison => ({ current, previous, delta, deltaPercent, direction })

const metrics = (overrides: Partial<DashboardMetrics> = {}): DashboardMetrics => ({
  careerAcSubmits: 373,
  careerSolvedProblems: 301,
  todayAcSubmits: 4,
  year: comparison(273, 60, 213, 355, "UP"),
  month: comparison(16, 22, -6, -27.3, "DOWN"),
  week: comparison(0, 4, -4, -100, "DOWN"),
  submits: {
    career: 622,
    today: 0,
    year: comparison(528, 94, 434, 461.7, "UP"),
    month: comparison(13, 81, -68, -84, "DOWN"),
    week: comparison(0, 7, -7, -100, "DOWN"),
  },
  excludedPlatforms: ["LEETCODE"],
  ...overrides,
})

const card = (key: string, value: DashboardMetrics = metrics()) => {
  const found = buildDashboardCards(value).find((item) => item.key === key)
  if (!found) throw new Error("缺少卡片 " + key)
  return found
}

describe("comparisonViewOf", () => {
  it("上期为 0：不计算变化率，不显示箭头/破折号，只留中性「较上期 0 次」", () => {
    const ac = comparisonViewOf(comparison(10, 0, 10, null, "UP"), "AC")
    expect(ac).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      caption: "较上期 0 次",
      tone: "neutral",
    })
    expect(ac.detail).toContain("上期 AC 0 次")
    const submit = comparisonViewOf(comparison(10, 0, 10, null, "UP"), "提交")
    expect(submit).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      caption: "较上期 0 次",
      tone: "neutral",
    })
    expect(submit.detail).toContain("上期提交 0 次")
    // 0 基准上后端即使给出 0% / FLAT 也不能当成有效变化率
    expect(comparisonViewOf(comparison(0, 0, 0, 0, "FLAT"))).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      tone: "neutral",
    })
    expect(JSON.stringify([ac, submit])).not.toMatch(/NaN|Infinity/)
  })

  it("正负百分比带方向符号，零与负零不出现 -0.0%，非零用对应名词写 detail", () => {
    expect(comparisonViewOf(comparison(236, 200, 36, 18, "UP"))).toMatchObject({
      hasDelta: true,
      arrow: "↑",
      percentText: "+18.0%",
      caption: "较上期",
      tone: "ok",
    })
    expect(comparisonViewOf(comparison(80, 90, -10, -11.1, "DOWN"))).toMatchObject({
      hasDelta: true,
      arrow: "↓",
      percentText: "-11.1%",
      tone: "bad",
    })
    const nearZero = comparisonViewOf(comparison(10, 10, 0, -0.04, "FLAT"))
    expect(nearZero.percentText).toBe("0.0%")
    expect(nearZero.hasDelta).toBe(true)
    expect(comparisonViewOf(comparison(10, 10, 0, 0, "FLAT"))).toMatchObject({
      hasDelta: true,
      direction: "FLAT",
      arrow: "→",
      percentText: "0.0%",
      tone: "neutral",
    })
    const submit = comparisonViewOf(comparison(528, 94, 434, 461.7, "UP"), "提交")
    expect(submit.percentText).toBe("+461.7%")
    expect(submit.detail).toBe("上期提交 94 次")
    expect(comparisonViewOf(comparison(273, 60, 213, 355, "UP"), "AC").detail).toBe("上期 AC 60 次")
  })

  it("对比缺失、上期缺失或百分比非有限数：不显示假箭头/破折号，不抛错", () => {
    const missing = comparisonViewOf(null)
    expect(missing).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      caption: "上期数据不可用",
      detail: "上期数据不可用",
      tone: "neutral",
    })
    const noPrevious = comparisonViewOf(comparison(10, null, null, 20, "UP"))
    expect(noPrevious).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      detail: "上期数据不可用",
      tone: "neutral",
    })
    const broken = comparisonViewOf(comparison(10, 10, 1, Number.NaN, null))
    expect(broken.hasDelta).toBe(false)
    expect(broken.direction).toBe("NONE")
    expect(broken.arrow).toBe("")
    expect(broken.percentText).toBe("")
    expect(broken.tone).toBe("neutral")
    expect(JSON.stringify([missing, noPrevious, broken])).not.toMatch(/NaN|Infinity/)
  })
})

describe("buildDashboardCards", () => {
  it("六卡固定顺序与 kicker / testId", () => {
    const cards = buildDashboardCards(metrics())
    expect(cards.map((item) => item.key)).toEqual([
      "career-ac",
      "career-solved",
      "today-ac",
      "year-ac",
      "month-ac",
      "week-ac",
    ])
    expect(cards.map((item) => item.kicker)).toEqual([
      "生涯",
      "总题数",
      "今日",
      "本年",
      "本月",
      "本周",
    ])
    expect(cards.map((item) => item.testId)).toEqual([
      "dashboard-career-ac",
      "dashboard-career-solved",
      "dashboard-today-ac",
      "dashboard-year-ac",
      "dashboard-month-ac",
      "dashboard-week-ac",
    ])
  })

  it("AC 是主态、提交是备选态，各取自己的字段（绝不拿 solved 冒充提交）", () => {
    const cards = buildDashboardCards(metrics())
    expect(cards[0].primary).toMatchObject({
      label: "累计 AC 次数",
      value: 373,
      valueText: "373",
      comparison: null,
    })
    expect(cards[0].alternate).toMatchObject({
      label: "累计提交次数",
      value: 622,
      valueText: "622",
      comparison: null,
    })
    expect(cards[0].alternate?.value).not.toBe(301)
    expect(cards[1]).toMatchObject({
      primary: { label: "累计通过题", value: 301, valueText: "301", comparison: null },
      alternate: null,
    })
    expect(cards[2].primary).toMatchObject({ label: "今日 AC", value: 4 })
    expect(cards[2].alternate).toMatchObject({ label: "今日提交", value: 0, valueText: "0" })

    expect(cards[3].primary).toMatchObject({ label: "本年 AC", value: 273, valueText: "273" })
    expect(cards[3].primary.comparison).toMatchObject({
      direction: "UP",
      percentText: "+355.0%",
      caption: "较上期",
      tone: "ok",
    })
    expect(cards[3].alternate).toMatchObject({
      label: "本年提交",
      value: 528,
      valueText: "528",
    })
    expect(cards[3].alternate?.comparison).toMatchObject({
      direction: "UP",
      percentText: "+461.7%",
      caption: "较上期",
      tone: "ok",
    })
    expect(cards[3].alternate?.comparison?.detail).toBe("上期提交 94 次")

    expect(cards[4].primary).toMatchObject({ label: "本月 AC", value: 16 })
    expect(cards[4].primary.comparison).toMatchObject({
      direction: "DOWN",
      percentText: "-27.3%",
      tone: "bad",
    })
    expect(cards[4].alternate).toMatchObject({ label: "本月提交", value: 13 })
    expect(cards[4].alternate?.comparison).toMatchObject({
      direction: "DOWN",
      percentText: "-84.0%",
      tone: "bad",
    })
    expect(cards[4].alternate?.comparison?.detail).toBe("上期提交 81 次")

    expect(cards[5].primary).toMatchObject({ label: "本周 AC", value: 0, valueText: "0" })
    expect(cards[5].primary.comparison).toMatchObject({
      direction: "DOWN",
      percentText: "-100.0%",
      tone: "bad",
    })
    expect(cards[5].alternate).toMatchObject({ label: "本周提交", value: 0, valueText: "0" })
    expect(cards[5].alternate?.comparison).toMatchObject({
      direction: "DOWN",
      percentText: "-100.0%",
      tone: "bad",
    })
  })

  it("旧后端缺 submits：五张可切换卡没有备选，主态（AC）保持不变", () => {
    const legacy = metrics({ submits: null })
    const cards = buildDashboardCards(legacy)
    expect(cards.map((item) => item.alternate)).toEqual([null, null, null, null, null, null])
    expect(cards[0].primary).toMatchObject({ label: "累计 AC 次数", value: 373 })
    expect(cards[3].primary).toMatchObject({ label: "本年 AC", value: 273 })
    expect(cards[5].primary).toMatchObject({ label: "本周 AC", value: 0 })
    const today = cards[2]
    expect(today.primary.label).toBe("今日 AC")
    expect(today.primary.value).toBe(4)
  })

  it("submits 部分字段为 null：仍可切换并显示「—」，不把缺失显示成 0", () => {
    const partial = metrics({
      submits: {
        career: null,
        today: 3,
        year: null,
        month: comparison(null, null, null, null, null),
        week: comparison(0, 8, -8, -100, "DOWN"),
      },
    })
    const cards = buildDashboardCards(partial)
    expect(cards[0].alternate).toMatchObject({
      label: "累计提交次数",
      value: null,
      valueText: "—",
      comparison: null,
    })
    expect(cards[2].alternate).toMatchObject({ label: "今日提交", value: 3, valueText: "3" })
    expect(cards[3].alternate).toMatchObject({
      label: "本年提交",
      value: null,
      valueText: "—",
    })
    expect(cards[3].alternate?.comparison).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      caption: "上期数据不可用",
      tone: "neutral",
      detail: "上期数据不可用",
    })
    expect(cards[4].alternate).toMatchObject({ label: "本月提交", value: null, valueText: "—" })
    expect(cards[4].alternate?.comparison).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
    })
    expect(cards[5].alternate).toMatchObject({ label: "本周提交", value: 0, valueText: "0" })
    expect(cards[5].alternate?.comparison).toMatchObject({
      direction: "DOWN",
      percentText: "-100.0%",
    })
    expect(JSON.stringify(cards)).not.toMatch(/NaN|Infinity/)
  })

  it("上期为 0 的 AC / 提交对比只留计数说明，非零上期仍保留变化率", () => {
    const cards = buildDashboardCards(
      metrics({
        week: comparison(5, 0, 5, null, "UP"),
        submits: { ...metrics().submits!, week: comparison(30, 0, 30, null, "UP") },
      }),
    )
    expect(cards[5].primary.comparison).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      caption: "较上期 0 次",
      tone: "neutral",
    })
    expect(cards[5].alternate?.comparison).toMatchObject({
      hasDelta: false,
      direction: "NONE",
      arrow: "",
      percentText: "",
      caption: "较上期 0 次",
      tone: "neutral",
    })
    expect(cards[3].primary.comparison).toMatchObject({
      hasDelta: true,
      direction: "UP",
      arrow: "↑",
      percentText: "+355.0%",
      tone: "ok",
    })
  })

  it("主态字段缺失显示「—」，不进空态也不补 0", () => {
    const missing = metrics({
      careerAcSubmits: null,
      careerSolvedProblems: null,
      todayAcSubmits: null,
      year: null,
      month: comparison(null, null, null, null, null),
      week: null,
      submits: null,
    })
    const cards = buildDashboardCards(missing)
    for (const item of cards) {
      expect(item.primary.valueText).toBe("—")
      expect(item.primary.value).toBeNull()
    }
    expect(JSON.stringify(cards)).not.toMatch(/NaN|Infinity/)
  })
})

describe("dashboardAriaLabel", () => {
  it("可切换卡同时给出 AC 与提交数值、当前状态随切换改变", () => {
    const career = card("career-ac")
    const ac = dashboardAriaLabel(career)
    expect(ac).toContain("累计 AC 次数 373")
    expect(ac).toContain("累计提交次数 622")
    expect(ac).toContain("当前显示累计 AC 次数")
    const submit = dashboardAriaLabel(career, true)
    expect(submit).toContain("累计 AC 次数 373")
    expect(submit).toContain("累计提交次数 622")
    expect(submit).toContain("当前显示累计提交次数")
    expect(submit).not.toBe(ac)
  })

  it("周期卡的 AC / 提交对比各用自己方向与百分比", () => {
    const year = card("year-ac")
    const ac = dashboardAriaLabel(year)
    expect(ac).toContain("本年 AC 273")
    expect(ac).toContain("+355.0%")
    expect(ac).toContain("当前显示本年 AC")
    const submit = dashboardAriaLabel(year, true)
    expect(submit).toContain("本年提交 528")
    expect(submit).toContain("+461.7%")
    expect(submit).toContain("当前显示本年提交")
  })

  it("上期为 0 或缺失的可访问名称不念占位破折号或箭头", () => {
    const zero = metrics({
      week: comparison(5, 0, 5, null, "UP"),
      submits: { ...metrics().submits!, week: comparison(30, 0, 30, null, "UP") },
    })
    const week = card("week-ac", zero)
    const acLabel = dashboardAriaLabel(week)
    expect(acLabel).toContain("本周 AC 5，较上期 0 次")
    expect(acLabel).not.toContain("↑")
    expect(acLabel).not.toContain("—")
    const submitLabel = dashboardAriaLabel(week, true)
    expect(submitLabel).toContain("本周提交 30，较上期 0 次")
    expect(submitLabel).not.toContain("↑")
    expect(submitLabel).not.toContain("—")

    const noPrevious = card(
      "year-ac",
      metrics({
        year: comparison(10, null, null, null, "UP"),
        submits: { ...metrics().submits!, year: comparison(12, null, null, null, "UP") },
      }),
    )
    expect(dashboardAriaLabel(noPrevious)).toContain("本年 AC 10，上期数据不可用")
    expect(dashboardAriaLabel(noPrevious)).not.toContain("—")
    expect(dashboardAriaLabel(noPrevious, true)).toContain("本年提交 12，上期数据不可用")
    expect(dashboardAriaLabel(noPrevious, true)).not.toContain("—")
  })

  it("总题数卡与旧后端卡的可访问名称里没有提交口径", () => {
    const solved = card("career-solved")
    expect(dashboardAriaLabel(solved)).toBe("总题数：累计通过题 301")
    expect(dashboardAriaLabel(solved, true)).not.toContain("提交")
    const legacy = metrics({ submits: null })
    expect(dashboardAriaLabel(card("career-ac", legacy))).toBe("生涯：累计 AC 次数 373")
    expect(dashboardAriaLabel(card("career-ac", legacy), true)).not.toContain("提交")
  })
})

describe("availabilityNoteOf", () => {
  it("说明同时覆盖 AC 次数、提交次数与窗口排除口径", () => {
    const note = availabilityNoteOf(metrics())
    expect(note).toContain("力扣")
    expect(note).toContain("没有提交流水")
    expect(note).toContain("AC 次数")
    expect(note).toContain("提交次数")
    expect(note).toContain("较上期对比")
    expect(note).toContain("汇总快照")
    expect(availabilityNoteOf(metrics({ excludedPlatforms: [] }))).toBe("")
  })
})
