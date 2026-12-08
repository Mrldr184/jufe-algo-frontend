/** 注册/改密的最小密码长度（与后端 SEC-15 校验口径一致） */
export const MIN_PASSWORD_LENGTH = 8

/**
 * 学号格式：7 位（0 + 入学年后两位 + 后 4 位，如 0256853）或
 * 10 位（22 固定 + 入学年后两位 + 0 + 后 4 位，如 2202506853）。
 * 前端只做「是否 7/10 位数字」的早校验，换算与名单匹配以后端为准。
 */
export const STUDENT_NO_PATTERN = /^(?:\d{7}|\d{10})$/

/** 是否 7 位或 10 位纯数字学号（认领注册页两种格式都能填） */
export const isValidStudentNo = (studentNo: unknown): boolean => {
  const value = typeof studentNo === "string" ? studentNo.trim() : String(studentNo ?? "").trim()
  return STUDENT_NO_PATTERN.test(value)
}

/** 原始密码长度校验（表单提交前执行，密码在提交时才做 SHA-256） */
export const checkPasswordLength = (password: unknown): boolean => {
  const value = typeof password === "string" ? password : String(password ?? "")
  return value.length >= MIN_PASSWORD_LENGTH
}

export default class Validate {
  static checkEmail(email: string): boolean {
    if (!email) return false
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  }

  static checkPassword(password: unknown): boolean {
    return checkPasswordLength(password)
  }

  static checkStudentNo(studentNo: unknown): boolean {
    return isValidStudentNo(studentNo)
  }
}
