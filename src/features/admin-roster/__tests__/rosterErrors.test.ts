/**
 * 导入失败 detail → 逐行问题列表。
 *
 * 事实源是后端当前返回的字符串格式（internal/org/internal/domain/roster.go 的
 * rowError / CheckDuplicateStudentIDs + app/roster.go archiveFailed 的文件名前缀）。
 * 只锁「能定位到哪一行、原因是什么」，不锁排版。
 */
import { describe, expect, it } from "vitest"
import { parseRosterFailure } from "../rosterErrors"

describe("parseRosterFailure", () => {
  it("单行错误：去掉文件名与行号前缀，行号单独给出", () => {
    const parsed = parseRosterFailure("文件 roster.xlsx：第 3 行：学号应为 10 位数字")
    expect(parsed.count).toBe(1)
    expect(parsed.hasRows).toBe(true)
    expect(parsed.issues[0]).toEqual({ row: 3, message: "学号应为 10 位数字" })
    // 原文一字不改地留着（复制/展开用）
    expect(parsed.raw).toBe("文件 roster.xlsx：第 3 行：学号应为 10 位数字")
  })

  it("重复学号：整批拒绝后的多条问题按分号拆开，各自定位到第一处行号", () => {
    const detail =
      "文件 名单.xlsx：名单存在重复学号，整批拒绝：" +
      "学号 2205910001（第 3 行与第 7 行重复）；学号 2205910002（第 4 行与第 9 行重复）"
    const parsed = parseRosterFailure(detail)
    expect(parsed.hasRows).toBe(true)
    expect(parsed.issues).toHaveLength(2)
    expect(parsed.issues[0]?.row).toBe(3)
    expect(parsed.issues[0]?.message).toContain("2205910001")
    // 两处行号都在原因里，没有被拆丢
    expect(parsed.issues[0]?.message).toContain("第 7 行")
    expect(parsed.issues[1]?.row).toBe(4)
    expect(parsed.issues[1]?.message).toContain("2205910002")
  })

  it("整份级问题（没有行号）：退化成一条，不当成行错误渲染", () => {
    const parsed = parseRosterFailure("文件 名单.xlsx：名单超过 2000 行上限（收到 2400 行）")
    expect(parsed.hasRows).toBe(false)
    expect(parsed.count).toBe(1)
    expect(parsed.issues[0]?.row).toBeNull()
    expect(parsed.issues[0]?.message).toContain("2000")
  })

  it("空 detail：零条问题，不抛异常", () => {
    expect(parseRosterFailure(undefined)).toEqual({ count: 0, issues: [], hasRows: false, raw: "" })
    expect(parseRosterFailure("   ").count).toBe(0)
  })

  it("没有「文件 」前缀、只有行号时也能解析（parser 直接返回行错误的形态）", () => {
    const parsed = parseRosterFailure("第 12 行：姓名不能为空且不超过 64 个字符")
    expect(parsed.hasRows).toBe(true)
    expect(parsed.issues[0]).toEqual({ row: 12, message: "姓名不能为空且不超过 64 个字符" })
  })

  it("文件名已在原因里（后端不再补「文件 」前缀）：仍按行渲染", () => {
    const parsed = parseRosterFailure("roster.xlsx 第 3 行：学号应为 10 位数字")
    expect(parsed.hasRows).toBe(true)
    expect(parsed.issues[0]).toEqual({ row: 3, message: "学号应为 10 位数字" })
  })

  it("单条原因里带分号不拆：仍是一条，行号与原因都不丢", () => {
    const parsed = parseRosterFailure("文件 名单.xlsx：第 8 行：班级名不能为空；请补全后重传")
    expect(parsed.count).toBe(1)
    expect(parsed.issues[0]?.row).toBe(8)
    expect(parsed.issues[0]?.message).toContain("班级名不能为空")
  })
})
