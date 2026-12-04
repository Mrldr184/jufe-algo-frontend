import { describe, expect, it } from "vitest"
import Validate, { checkPasswordLength, isValidStudentNo, MIN_PASSWORD_LENGTH } from "../validate"

describe("SEC-15 注册密码强度", () => {
  it("原始密码长度 >= 8 位通过", () => {
    expect(MIN_PASSWORD_LENGTH).toBe(8)
    expect(checkPasswordLength("12345678")).toBe(true)
    expect(checkPasswordLength("a".repeat(8))).toBe(true)
  })

  it("少于 8 位/空值/非字符串安全拒绝", () => {
    expect(checkPasswordLength("1234567")).toBe(false)
    expect(checkPasswordLength("")).toBe(false)
    expect(checkPasswordLength(null)).toBe(false)
    expect(checkPasswordLength(undefined)).toBe(false)
    expect(Validate.checkPassword("short")).toBe(false)
    expect(Validate.checkPassword("longenough")).toBe(true)
  })
})

describe("认领注册学号格式（7 位 / 10 位都能填）", () => {
  it("7 位与 10 位纯数字通过（真实样例）", () => {
    expect(isValidStudentNo("0256853")).toBe(true)
    expect(isValidStudentNo("2202506853")).toBe(true)
    expect(isValidStudentNo(" 0256853 ")).toBe(true)
    expect(Validate.checkStudentNo("2202406853")).toBe(true)
  })

  it("位数/非数字/空值拒绝", () => {
    expect(isValidStudentNo("6853")).toBe(false)
    expect(isValidStudentNo("025685")).toBe(false)
    expect(isValidStudentNo("02568531")).toBe(false)
    expect(isValidStudentNo("02568a3")).toBe(false)
    expect(isValidStudentNo("")).toBe(false)
    expect(isValidStudentNo(undefined)).toBe(false)
  })
})

describe("邮箱校验（回归）", () => {
  it("合法/非法邮箱", () => {
    expect(Validate.checkEmail("a@b.co")).toBe(true)
    expect(Validate.checkEmail("bad-email")).toBe(false)
    expect(Validate.checkEmail("")).toBe(false)
  })
})
