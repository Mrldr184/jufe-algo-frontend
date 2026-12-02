/** 注册/改密的最小密码长度（与后端 SEC-15 校验口径一致） */
export const MIN_PASSWORD_LENGTH = 8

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
}
