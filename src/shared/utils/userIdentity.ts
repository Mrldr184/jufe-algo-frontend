/** 后台人员展示口径：姓名优先，用户名兜底，缺失绝不拿 UUID 冒充姓名。 */
const clean = (value: unknown): string => (typeof value === "string" ? value.trim() : "")

export const formatUserIdentity = (
  name: unknown,
  username: unknown,
  fallback = "未知用户",
): string => {
  const displayName = clean(name)
  const rawUsername = clean(username)
  const handle = rawUsername.replace(/^@+/, "")
  if (displayName && handle) return `${displayName} · @${handle}`
  if (displayName) return displayName
  return rawUsername || fallback
}

/** 姓名优先、用户名兜底的单个首字（按代码点取，防止代理对被截断）。 */
export const avatarInitialOf = (name: unknown, username?: unknown): string => {
  const displayName = clean(name)
  const handle = clean(username)
  const source = displayName || handle
  if (!source) return ""
  return Array.from(source)[0] ?? ""
}
