import { describe, expect, it } from "vitest"
import { normalizeVerdict } from "../verdict"

describe("normalizeVerdict", () => {
  it("后端归一值直接映射为短判定", () => {
    expect(normalizeVerdict("AC")).toMatchObject({ label: "AC", tone: "ac" })
    expect(normalizeVerdict("WA")).toMatchObject({ label: "WA", tone: "wa" })
    expect(normalizeVerdict("TLE")).toMatchObject({ label: "TLE", tone: "wa" })
    expect(normalizeVerdict("MLE")).toMatchObject({ label: "MLE", tone: "wa" })
    expect(normalizeVerdict("RE")).toMatchObject({ label: "RE", tone: "wa" })
    expect(normalizeVerdict("CE")).toMatchObject({ label: "CE", tone: "wa" })
    expect(normalizeVerdict("OLE")).toMatchObject({ label: "OLE", tone: "wa" })
    expect(normalizeVerdict("PE")).toMatchObject({ label: "PE", tone: "wa" })
  })

  it("平台原文收敛成短判定，full 保留原文", () => {
    expect(normalizeVerdict("Accepted")).toMatchObject({ label: "AC", tone: "ac" })
    expect(normalizeVerdict("Wrong Answer")).toMatchObject({
      label: "WA",
      tone: "wa",
      full: "Wrong Answer",
    })
    expect(normalizeVerdict("WRONG_ANSWER")).toMatchObject({ label: "WA", tone: "wa" })
    expect(normalizeVerdict("Time Limit Exceeded")).toMatchObject({ label: "TLE", tone: "wa" })
    expect(normalizeVerdict("Memory Limit Exceeded")).toMatchObject({ label: "MLE", tone: "wa" })
    expect(normalizeVerdict("Runtime Error")).toMatchObject({ label: "RE", tone: "wa" })
    expect(normalizeVerdict("Compilation Error")).toMatchObject({ label: "CE", tone: "wa" })
    expect(normalizeVerdict("Output Limit Exceeded")).toMatchObject({ label: "OLE", tone: "wa" })
    expect(normalizeVerdict("Presentation Error")).toMatchObject({ label: "PE", tone: "wa" })
    expect(normalizeVerdict("部分正确")).toMatchObject({ label: "WA", tone: "wa" })
    expect(normalizeVerdict("超时")).toMatchObject({ label: "TLE", tone: "wa" })
    expect(normalizeVerdict("编译错误")).toMatchObject({ label: "CE", tone: "wa" })
  })

  it("未知 / 空值统一显示「—」，不出现长英文撑宽徽章", () => {
    expect(normalizeVerdict("UNKNOWN")).toMatchObject({ label: "—", tone: "wa" })
    expect(normalizeVerdict("")).toMatchObject({ label: "—", tone: "wa", full: "" })
    expect(normalizeVerdict(undefined)).toMatchObject({ label: "—", tone: "wa" })
  })
})
