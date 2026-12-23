/**
 * OJ 用户名前端早校验与「是否同号」口径（真实唯一性/归属由后端判定）。
 *
 * 与后端 NormalizeUsername 的同号口径对齐：牛客可粘贴个人主页链接，服务端会把它
 * 归一成链接里的数字 ID；其余平台 trim 后精确比较（CF handle 区分大小写）。
 * 后端不认识的链接会归一为空串，这里同样返回空串，所以不会被误判成同号。
 */
const NOWCODER_PROFILE_ID_RE = /\/(?:profile|users)\/([0-9]+)/i

const canonicalOjHandle = (platform: string, raw: string): string => {
  const value = raw.trim()
  if (platform.trim().toUpperCase() !== "NOWCODER") return value
  if (/^[0-9]+$/.test(value)) return value
  if (!value.toLowerCase().includes("nowcoder.com") && !value.startsWith("/")) return ""
  return NOWCODER_PROFILE_ID_RE.exec(value)?.[1] ?? ""
}

export const isSameOjHandle = (platform: string, current: string, next: string): boolean =>
  canonicalOjHandle(platform, current) === canonicalOjHandle(platform, next)

/** 绑定用户名前端早校验（真实唯一性/归属由后端判定） */
export const checkOjUsername = (username: unknown): { ok: boolean; error: string } => {
  const value = typeof username === "string" ? username.trim() : String(username ?? "").trim()
  if (!value) return { ok: false, error: "请填写 OJ 用户名" }
  if (value.length > 64) return { ok: false, error: "用户名过长（最多 64 字符）" }
  if (/\s/.test(value)) return { ok: false, error: "用户名不能包含空格" }
  return { ok: true, error: "" }
}
