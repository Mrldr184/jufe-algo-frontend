/**
 * 统一 HTTP 客户端（路线 A：HttpOnly Cookie + Redis Session）
 *
 * - 所有请求携带会话 Cookie（withCredentials），不再手写 Authorization 头
 * - 401 统一清理会话并跳转登录页；登录/注册提交与会话初始化探测除外，避免死循环
 * - 错误日志只输出 { status, url, message }，禁止打印完整 axios 对象
 */
import axios, { type AxiosError, type InternalAxiosRequestConfig } from "axios"

export const httpClient = axios.create({
  timeout: 15000,
  withCredentials: true,
})

/** 401 全局处理需要排除的路径：会话初始化探测与登录/注册/认领注册提交（公开接口） */
const AUTH_EXEMPT_PATHS = [
  "/api/user/auth/me",
  "/api/user/auth/login",
  "/api/user/auth/register",
  "/api/user/auth/claim-register",
]

/** 登录页跳转防抖，避免并发 401 触发多次 router.replace */
const REDIRECT_DEBOUNCE_MS = 300

let redirectTimer: ReturnType<typeof setTimeout> | null = null

/** 只打印必要的错误摘要，避免把完整 axios 对象（含 Cookie、请求体）写进控制台 */
export function logApiError(error: unknown): void {
  const err = error as any
  const status = Number(err?.response?.status || 0)
  const url = String(err?.config?.url || "")
  const data = err?.response?.data
  const message = String(
    (typeof data === "object" && data ? (data.message ?? data.error ?? data.reason) : data) ||
      err?.message ||
      "",
  )
  console.error("[api]", { status, url, message })
}

/** 取请求路径（不含查询串），用于 401 排除判断 */
function requestPath(config?: InternalAxiosRequestConfig): string {
  const url = String(config?.url || "")
  if (!url) return ""
  const base = typeof window !== "undefined" ? window.location.origin : "http://localhost"
  try {
    return new URL(url, base).pathname
  } catch {
    return url.split("?")[0] || url
  }
}

function isAuthExempt(config?: InternalAxiosRequestConfig): boolean {
  const path = requestPath(config)
  return AUTH_EXEMPT_PATHS.some((item) => path === item)
}

/** 401：立即清空本地会话，防抖后跳转登录页并带上 redirect，登录页/公开页不再跳转 */
function handleUnauthorized(): void {
  void (async () => {
    try {
      const [{ useUserStore }, { default: router }] = await Promise.all([
        import("@/stores/user"),
        import("@/router"),
      ])
      useUserStore().clearSession()

      const current = router.currentRoute.value
      if (current.name === "Login" || current.meta.public) return

      if (redirectTimer) return
      redirectTimer = setTimeout(() => {
        redirectTimer = null
        const latest = router.currentRoute.value
        // 防抖窗口内可能已经跳到登录页，避免登录页死循环
        if (latest.name === "Login" || latest.meta.public) return
        router
          .replace({
            path: "/login",
            query: { redirect: latest.fullPath },
          })
          .catch(() => {
            // 路由跳转失败时忽略，下一次 401 会再次处理
          })
      }, REDIRECT_DEBOUNCE_MS)
    } catch {
      // store/router 尚未就绪时忽略，后续 401 会再次触发
    }
  })()
}

httpClient.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (
      error.response?.status === 401 &&
      !isAuthExempt(error.config as InternalAxiosRequestConfig)
    ) {
      handleUnauthorized()
    }
    logApiError(error)
    return Promise.reject(error)
  },
)
