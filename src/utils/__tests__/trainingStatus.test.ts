import { describe, expect, it } from "vitest"
import type { CoreStatisticPeriodData, CoreSubmitLogGetByIdData } from "../api"
import {
  buildTrainingPortrait,
  buildTrainingStatuses,
  computeAcRate,
  computeProblemSolveRate,
  computeSubmitAcceptRate,
} from "../trainingStatus"

const zeroPeriodItem = () => ({
  today: 0,
  thisWeek: 0,
  lastWeek: 0,
  thisMonth: 0,
  lastMonth: 0,
  thisYear: 0,
  lastYear: 0,
  total: 0,
})

const emptyPeriod = (): CoreStatisticPeriodData => ({
  ac: zeroPeriodItem(),
  submit: zeroPeriodItem(),
})

const submit = (
  status: string,
  time: number,
  problem = "A",
  platform = "AtCoder",
): CoreSubmitLogGetByIdData => ({
  id: time,
  userId: 1,
  platform: platform as any,
  contest: "contest",
  problem,
  submitId: `${platform}-${problem}-${time}`,
  lang: "C++",
  status,
  time: String(time),
})

const nowSeconds = () => Math.floor(Date.now() / 1000)

describe("AC 率口径（BIZ-02）", () => {
  it("页面统一口径 = 去重 AC 题数 / 提交次数", () => {
    expect(computeAcRate(3, 20)).toBeCloseTo(0.15)
    expect(computeAcRate(5, 5)).toBe(1)
    expect(computeAcRate(0, 0)).toBeNull()
    expect(computeAcRate(5, 0)).toBeNull()
  })

  it("提交通过率按 AC 提交次数 / 提交次数计算", () => {
    const logs = [
      submit("AC", 1, "A"),
      submit("AC", 2, "B"),
      submit("WA", 3, "C"),
      submit("OK", 4, "D"),
    ]
    expect(computeSubmitAcceptRate(logs)).toBeCloseTo(0.75)
    expect(computeSubmitAcceptRate([])).toBeNull()
  })

  it("题目解决率按去重题目计算（同题 WA 后 AC 仍算解决）", () => {
    const solvedAfterWa = [submit("AC", 1, "A"), submit("WA", 2, "A"), submit("AC", 3, "B")]
    expect(computeProblemSolveRate(solvedAfterWa)).toBe(1)
    expect(computeProblemSolveRate([submit("AC", 1, "A"), submit("WA", 2, "B")])).toBeCloseTo(0.5)
    expect(computeProblemSolveRate([])).toBeNull()
  })

  it("WA 战神判定使用与页面一致的 AC 率（不是提交通过率）", () => {
    const period = emptyPeriod()
    period.ac.thisWeek = 3
    period.submit.thisWeek = 20
    const badges = buildTrainingStatuses({ period })
    expect(badges.some((badge) => badge.label === "WA 战神")).toBe(true)
  })
})

describe("训练画像 verdict 口径（BIZ-01）", () => {
  it("历史 OK 状态也计入 AC 题数", () => {
    const base = nowSeconds() - 3600
    const logs = [
      submit("OK", base, "A"),
      submit("AC", base + 10, "B"),
      submit("WA", base + 20, "C"),
    ]
    const portrait = buildTrainingPortrait({ period: emptyPeriod(), recentLogs: logs })
    expect(portrait.recent30Summary).toContain("AC 2 题")
    expect(portrait.recent30Summary).toContain("提交 3 次")
  })
})
