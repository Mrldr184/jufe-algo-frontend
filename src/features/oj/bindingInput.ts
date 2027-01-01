/**
 * OJ 用户名前端早校验与「是否同号」口径（真实唯一性/归属由后端判定）。
 *
 * 与后端 NormalizeUsername / PublicHandle 同口径：先拒绝任何位置的 U+FEFF（Go 的
 * TrimSpace 不去 BOM，而 JS trim 会），再 trim 首尾普通空白后要求 1..64（UTF-16
 * 长度，与 JS String.length 一致），不允许 Unicode 空白与控制字符；牛客只收 1..20
 * 位数字 ID（个人主页链接先归一成链接里的数字 ID 再判长），力扣只收字母、数字、
 * 下划线和连字符；其余平台 trim 后精确比较（CF handle 区分大小写）。后端不认识的
 * 链接会归一为空串，这里同样返回空串，所以不会被误判成同号。
 */
const NOWCODER_PROFILE_ID_RE = /\/(?:profile|users)\/([0-9]+)/i
const NOWCODER_ID_RE = /^[0-9]{1,20}$/
const LEETCODE_HANDLE_RE = /^[A-Za-z0-9_-]{1,64}$/

// BOM 必须先于 trim 检查：JS trim 会把它当空白剥掉而 Go 的 TrimSpace 不会。
const hasBom = (value: string): boolean => value.includes("\uFEFF")

// 控制字符（C0/DEL/C1）与后端 PublicHandle 的拒绝集合一致；在 trim 之后检查，
// 以便与 Go TrimSpace 一样放行首尾 Tab/换行等普通空白。
const hasControl = (value: string): boolean => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index)
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true
  }
  return false
}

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
export const checkOjUsername = (
  username: unknown,
  platform?: string | null,
): { ok: boolean; error: string } => {
  const raw = typeof username === "string" ? username : String(username ?? "")
  if (hasBom(raw)) {
    return { ok: false, error: "用户名不能包含控制字符" }
  }
  const value = raw.trim()
  if (hasControl(value)) {
    return { ok: false, error: "用户名不能包含控制字符" }
  }
  if (!value) return { ok: false, error: "请填写 OJ 用户名" }
  const code = typeof platform === "string" ? platform.trim().toUpperCase() : ""
  if (code === "NOWCODER") {
    if (!NOWCODER_ID_RE.test(canonicalOjHandle(code, value))) {
      return {
        ok: false,
        error: "牛客需要填数字 ID（个人主页链接里的那串数字），不是昵称。",
      }
    }
    return { ok: true, error: "" }
  }
  if (value.length > 64) return { ok: false, error: "用户名过长（最多 64 字符）" }
  if (code === "LEETCODE") {
    if (!LEETCODE_HANDLE_RE.test(value)) {
      return { ok: false, error: "力扣用户名只能包含字母、数字、下划线和连字符" }
    }
    return { ok: true, error: "" }
  }
  if (/\s/.test(value)) return { ok: false, error: "用户名不能包含空格" }
  return { ok: true, error: "" }
}
