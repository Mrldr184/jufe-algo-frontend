import { describe, expect, it } from "vitest"
import {
  checkName,
  checkPasswordConfirm,
  checkPasswordPolicy,
  checkUsername,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
} from "../password"

describe("密码策略（ADR-017：10..128）", () => {
  it("边界值：10 位通过、9 位拒绝、128 位通过、129 位拒绝", () => {
    expect(PASSWORD_MIN_LENGTH).toBe(10)
    expect(PASSWORD_MAX_LENGTH).toBe(128)
    expect(checkPasswordPolicy("a".repeat(10)).ok).toBe(true)
    expect(checkPasswordPolicy("a".repeat(9)).ok).toBe(false)
    expect(checkPasswordPolicy("a".repeat(128)).ok).toBe(true)
    expect(checkPasswordPolicy("a".repeat(129)).ok).toBe(false)
  })

  it("非字符串/空值安全拒绝", () => {
    expect(checkPasswordPolicy("").ok).toBe(false)
    expect(checkPasswordPolicy(null).ok).toBe(false)
    expect(checkPasswordPolicy(undefined).ok).toBe(false)
  })

  it("确认密码：空、不一致、一致", () => {
    expect(checkPasswordConfirm("abcdefghij", "").ok).toBe(false)
    expect(checkPasswordConfirm("abcdefghij", "abcdefghik").ok).toBe(false)
    expect(checkPasswordConfirm("abcdefghij", "abcdefghij").ok).toBe(true)
  })
})

describe("用户名 / 姓名（《数据长什么样》 约束）", () => {
  it("用户名 3..32 位字母数字下划线", () => {
    expect(checkUsername("s20230001").ok).toBe(true)
    expect(checkUsername("ab").ok).toBe(false)
    expect(checkUsername("a b").ok).toBe(false)
    expect(checkUsername("").ok).toBe(false)
    expect(checkUsername("a".repeat(33)).ok).toBe(false)
  })

  it("姓名 1..64 字符（按码点计）", () => {
    expect(checkName("张三").ok).toBe(true)
    expect(checkName("  ").ok).toBe(false)
    expect(checkName("张".repeat(64)).ok).toBe(true)
    expect(checkName("张".repeat(65)).ok).toBe(false)
  })
})
