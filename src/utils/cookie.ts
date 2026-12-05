/**
 * 登录 Cookie 可用性检测与安全跳转工具。
 *
 * 为什么需要：
 * - navigator.cookieEnabled 只代表浏览器总体开关，无法反映 SameSite/Secure/隐私模式等
 *   对具体 Cookie 的拦截（MDN 已说明）；移动端浏览器、无痕模式、远程/云环境还可能
 *   完全丢弃 Set-Cookie，表现为「登录成功但立刻被弹回登录页」。
 * - 因此登录前先写一个测试 Cookie 并读回；登录后再请求 /auth/me 确认 HttpOnly 会话
 *   Cookie 真正生效；最后用整页跳转让浏览器先提交 Cookie 再进入业务页面。
 */

export type CookieBlockReason = "ok" | "insecure" | "disabled" | "blocked"

export interface CookieAvailability {
  ok: boolean
  reason: CookieBlockReason
}

/** 测试 Cookie 名；带固定前缀便于清理，避免与业务 Cookie 冲突 */
export const COOKIE_PROBE_NAME = "__jufe_cookie_probe__"

/**
 * 根据页面协议、浏览器 Cookie 开关与测试 Cookie 写入结果判定可用性。
 * 抽成纯函数便于单测；浏览器环境由 browserCookieAvailability() 组装。
 */
export function evaluateCookieAvailability(input: {
  protocol: string
  cookieEnabled: boolean
  testCookieWritable: boolean
}): CookieAvailability {
  if (input.protocol !== "https:") return { ok: false, reason: "insecure" }
  if (!input.cookieEnabled) return { ok: false, reason: "disabled" }
  if (!input.testCookieWritable) return { ok: false, reason: "blocked" }
  return { ok: true, reason: "ok" }
}

/** 写入一个 Secure + SameSite=Lax 的测试 Cookie 再读回，验证当前页面能否真正保存 Cookie。 */
export function testCookieWritable(): boolean {
  if (typeof document === "undefined") return false
  const token = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  try {
    document.cookie = `${COOKIE_PROBE_NAME}=${token}; Path=/; Max-Age=120; SameSite=Lax; Secure`
    const writable = document.cookie
      .split(";")
      .some((item) => item.trim() === `${COOKIE_PROBE_NAME}=${token}`)
    document.cookie = `${COOKIE_PROBE_NAME}=; Path=/; Max-Age=0; SameSite=Lax; Secure`
    return writable
  } catch {
    return false
  }
}

/** 当前页面 Cookie 可用性（登录前调用）。 */
export function browserCookieAvailability(): CookieAvailability {
  const protocol = typeof window === "undefined" ? "" : window.location.protocol
  const cookieEnabled = typeof navigator === "undefined" ? false : navigator.cookieEnabled !== false
  return evaluateCookieAvailability({
    protocol,
    cookieEnabled,
    testCookieWritable: testCookieWritable(),
  })
}

/** 只允许站内相对路径跳转，防止 redirect 参数被利用做开放重定向。 */
export function safeRedirectPath(raw: unknown, fallback = "/"): string {
  const text = typeof raw === "string" ? raw.trim() : ""
  if (!text) return fallback
  if (!text.startsWith("/") || text.startsWith("//") || text.includes("\\\\")) return fallback
  return text
}

/** 本地开发主机名（这类主机没有 HTTPS 证书，不能强制跳 https）。 */
export function isLocalHostname(hostname: string): boolean {
  // 去掉 IPv6 的方括号：[::1] -> ::1
  const host = String(hostname || "")
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, "")
  return host === "localhost" || host === "127.0.0.1" || host === "::1"
}

/**
 * 是否应该把当前页面整页替换到同源 HTTPS。
 * 抽成纯函数便于单测：只有「http 且非本地环境且非开发模式」才跳，
 * 否则本地 npm run dev 打开 http://127.0.0.1:3000/login 会被跳到没有证书的
 * https://127.0.0.1:3000 并直接 ERR_SSL_PROTOCOL_ERROR；线上 HTTPS 不受影响。
 */
export function shouldRedirectToSecurePage(input: {
  protocol: string
  hostname: string
  dev: boolean
}): boolean {
  if (input.dev) return false
  if (input.protocol !== "http:") return false
  return !isLocalHostname(input.hostname)
}

/** 把非本地的 HTTP 页面整页替换到同源 HTTPS（用于极少数未经过 Nginx 跳转的场景）。 */
export function redirectToSecurePage(): boolean {
  if (typeof window === "undefined") return false
  const dev = Boolean(import.meta.env?.DEV)
  if (
    !shouldRedirectToSecurePage({
      protocol: window.location.protocol,
      hostname: window.location.hostname,
      dev,
    })
  ) {
    return false
  }
  window.location.replace(
    `https://${window.location.host}${window.location.pathname}${window.location.search}`,
  )
  return true
}
