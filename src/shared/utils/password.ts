/**
 * 密码策略（ADR-017：10..128，服务端 Argon2id；前端只做长度早校验）。
 *
 * 与后端 internal/iam/internal/domain/login.go 的 MinPasswordLen/MaxPasswordLen
 * 逐字对齐；不要在前端另加字符种类规则（策略变更只改 ADR 与后端）。
 */

export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_LENGTH = 128

export interface PasswordCheck {
  ok: boolean
  /** 不通过时的中文原因；通过为空串 */
  error: string
}

/** 新密码策略校验（注册 / 改密的新密码） */
export const checkPasswordPolicy = (password: unknown): PasswordCheck => {
  const value = typeof password === "string" ? password : String(password ?? "")
  if (value.length < PASSWORD_MIN_LENGTH) {
    return { ok: false, error: "密码至少 " + PASSWORD_MIN_LENGTH + " 位" }
  }
  if (value.length > PASSWORD_MAX_LENGTH) {
    return { ok: false, error: "密码不能超过 " + PASSWORD_MAX_LENGTH + " 位" }
  }
  return { ok: true, error: "" }
}

/** 两次输入是否一致（注册/改密的确认框） */
export const checkPasswordConfirm = (password: unknown, confirm: unknown): PasswordCheck => {
  const a = typeof password === "string" ? password : String(password ?? "")
  const b = typeof confirm === "string" ? confirm : String(confirm ?? "")
  if (!b) return { ok: false, error: "请再次输入密码" }
  if (a !== b) return { ok: false, error: "两次输入的密码不一致" }
  return { ok: true, error: "" }
}
/**
 * 用户名格式（《数据长什么样》 iam.users CHECK：^[A-Za-z0-9_]{3,32}$）。
 * 与后端 domain.ValidateUsername 同口径。
 */
export const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,32}$/

export const checkUsername = (username: unknown): PasswordCheck => {
  const value = typeof username === "string" ? username.trim() : String(username ?? "").trim()
  if (!value) return { ok: false, error: "用户名不能为空" }
  if (!USERNAME_PATTERN.test(value)) {
    return { ok: false, error: "用户名须为 3..32 位字母、数字或下划线" }
  }
  return { ok: true, error: "" }
}

/** 姓名（《数据长什么样》：1..64 个字符，trim 后计） */
export const checkName = (name: unknown): PasswordCheck => {
  const value = typeof name === "string" ? name.trim() : String(name ?? "").trim()
  if (!value) return { ok: false, error: "姓名不能为空" }
  if ([...value].length > 64) return { ok: false, error: "姓名不能超过 64 个字符" }
  return { ok: true, error: "" }
}
