/**
 * 系统配置值纯函数（JSON 语法 / 教师邀请码形状 / 已知键判断）。
 */
import { describe, expect, it } from "vitest"
import {
  TEACHER_INVITE_KEY,
  isKnownSystemConfigKey,
  parseConfigDraft,
  prettyConfigValue,
  validateSystemConfigValue,
} from "../configValue"

const HASH = "ab".repeat(32)

describe("系统配置值校验（W5 ADM/OPS）", () => {
  it("解析合法 JSON 对象", () => {
    const parsed = parseConfigDraft(`{"salt":"00ff","hash":"${HASH}"}`)
    expect(parsed.error).toBe("")
    expect(parsed.value).toEqual({ salt: "00ff", hash: HASH })
  })

  it("拒绝非对象：数组 / 标量 / null / 空文本", () => {
    for (const text of ["[1,2]", '"x"', "42", "null", "   "]) {
      const parsed = parseConfigDraft(text)
      expect(parsed.value).toBeNull()
      expect(parsed.error).not.toBe("")
    }
  })

  it("JSON 语法错误给出可直接展示的提示", () => {
    const parsed = parseConfigDraft("{broken")
    expect(parsed.value).toBeNull()
    expect(parsed.error).toContain("JSON 语法错误")
  })

  it("教师邀请码：只允许 salt/hash 且格式严格", () => {
    const ok = { salt: "00ff", hash: HASH }
    expect(validateSystemConfigValue(TEACHER_INVITE_KEY, ok)).toBe("")
    expect(validateSystemConfigValue(TEACHER_INVITE_KEY, { ...ok, extra: 1 })).toContain(
      "只允许 salt 与 hash",
    )
    expect(validateSystemConfigValue(TEACHER_INVITE_KEY, { salt: "abc", hash: HASH })).toContain(
      "偶数长度",
    )
    expect(
      validateSystemConfigValue(TEACHER_INVITE_KEY, { salt: "00ff", hash: "ab".repeat(31) }),
    ).toContain("64 位")
    expect(validateSystemConfigValue(TEACHER_INVITE_KEY, { salt: "00fg", hash: HASH })).toContain(
      "十六进制",
    )
    expect(validateSystemConfigValue(TEACHER_INVITE_KEY, { salt: "", hash: HASH })).toContain(
      "非空",
    )
  })

  it("未知键只要求对象，不做业务解释", () => {
    expect(validateSystemConfigValue("export.max_rows", { rows: 1000 })).toBe("")
    expect(isKnownSystemConfigKey("export.max_rows")).toBe(false)
    expect(isKnownSystemConfigKey(TEACHER_INVITE_KEY)).toBe(true)
  })

  it("prettyConfigValue 回填编辑器文本并可往返解析", () => {
    const value = { salt: "00ff", hash: HASH }
    const text = prettyConfigValue(value)
    expect(text).toContain('"salt": "00ff"')
    expect(parseConfigDraft(text).value).toEqual(value)
    expect(prettyConfigValue(null)).toBe("{}")
    expect(prettyConfigValue([1, 2])).toBe("{}")
  })
})
