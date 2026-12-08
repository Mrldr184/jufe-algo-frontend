/**
 * 认证 store（F03）：会话状态的唯一来源。
 *
 * - 会话由后端 HttpOnly Cookie 承载（ADR-001），前端只在内存里保留用户摘要与 CSRF token。
 * - ensureInitialized() 并发去重；失败不缓存（可重试），与 v1 语义一致。
 * - 角色：后端返回字符串枚举（UserRole: STUDENT/ASSISTANT/ADMIN/TEACHER，08 §0.1），
 *   前端不做角色编号换算（v1 的 roleId 0~3 已废弃）。
 */
import { computed, ref } from "vue"
import { defineStore } from "pinia"
import { client, configureClient, problemOf } from "@/shared/api/client"
import { problemMessage, type Problem } from "@/shared/api/problem"
import type { components } from "@/api/gen/types"
import { toast } from "@/shared/utils/toast"

export type UserRole = components["schemas"]["UserRole"]
export type UserSummary = components["schemas"]["UserSummary"]

/** 会话内存态（csrf_token 只在内存，不进 localStorage —— ADR-001） */
interface SessionPayload {
  user: UserSummary
  csrf_token: string
}

const LOGIN_PATH = "/login"

/** 登录后跳转的站内白名单校验（防开放重定向） */
export const safeRedirect = (raw: unknown, fallback = "/"): string => {
  const value = typeof raw === "string" ? raw.trim() : ""
  if (!value.startsWith("/") || value.startsWith("//")) return fallback
  if (value.startsWith("/login") || value.startsWith("/register")) return fallback
  return value
}

export const useAuthStore = defineStore("auth", () => {
  const user = ref<UserSummary | null>(null)
  const csrfToken = ref<string | null>(null)
  const initialized = ref(false)
  const loading = ref(false)
  const lastError = ref<Problem | null>(null)

  const isLogin = computed(() => user.value !== null)
  const role = computed<UserRole | null>(() => user.value?.role ?? null)
  const isAdmin = computed(() => role.value === "ADMIN")
  const isAssistant = computed(() => role.value === "ASSISTANT")
  const isTeacher = computed(() => role.value === "TEACHER")
  const isStudent = computed(() => role.value === "STUDENT")
  /** staff = 助教 / 管理员 / 教师（08 §0.1 的 staff 口径） */
  const isStaff = computed(() => isAssistant.value || isAdmin.value || isTeacher.value)

  let initPromise: Promise<boolean> | null = null

  const setSession = (payload: SessionPayload): void => {
    user.value = payload.user
    csrfToken.value = payload.csrf_token
    initialized.value = true
    lastError.value = null
  }

  const clearSession = (): void => {
    user.value = null
    csrfToken.value = null
    // 注意：不清 initialized —— 已确认过「未登录」，除非 force 重试
  }

  /** 登录：POST /api/auth/session（用户名/密码明文走 TLS，无客户端预哈希 —— ADR-017） */
  const login = async (username: string, password: string): Promise<Problem | null> => {
    loading.value = true
    lastError.value = null
    const { data, response } = await client.POST("/api/auth/session", {
      body: { username, password },
    })
    loading.value = false
    const problem = problemOf(response, data)
    if (problem || !data) {
      lastError.value = problem
      return problem
    }
    setSession(data as SessionPayload)
    return null
  }

  /** 登出：DELETE /api/auth/session（幂等；成功/未登录都可） */
  const logout = async (): Promise<void> => {
    const { response, data } = await client.DELETE("/api/auth/session")
    const problem = problemOf(response, data)
    clearSession()
    initialized.value = true
    if (problem && problem.status !== 401) {
      toast.error(problemMessage(problem))
    }
  }

  /** 恢复会话：并发去重；force=true 时强制重新探测 */
  const ensureInitialized = async (force = false): Promise<boolean> => {
    if (!force && initialized.value) return isLogin.value
    if (initPromise) return initPromise
    loading.value = true
    initPromise = (async () => {
      const { data, response } = await client.GET("/api/auth/session")
      loading.value = false
      const problem = problemOf(response, data)
      if (problem || !data) {
        // 401 = 未登录（正常态，不算错误）；其他错误记录下来供页面提示
        if (problem && problem.status !== 401) lastError.value = problem
        clearSession()
        initialized.value = true
        return false
      }
      setSession(data as SessionPayload)
      return true
    })().finally(() => {
      initPromise = null
    })
    return initPromise
  }

  return {
    // state
    user,
    csrfToken,
    initialized,
    loading,
    lastError,
    // getters
    isLogin,
    role,
    isAdmin,
    isAssistant,
    isTeacher,
    isStudent,
    isStaff,
    // actions
    setSession,
    clearSession,
    login,
    logout,
    ensureInitialized,
  }
})

/**
 * 把 store 接进 shared/api/client（401 跳登录 + CSRF token 来源）。
 * 由 app/main.ts 在 router 创建后调用一次。
 */
export const installAuthClientHooks = (navigateToLogin: (problem: Problem) => void): void => {
  configureClient({
    getCsrfToken: () => useAuthStore().csrfToken,
    onUnauthenticated: (problem) => {
      const store = useAuthStore()
      store.clearSession()
      navigateToLogin(problem)
    },
    onTrace: (traceId, path) => {
      if (!traceId) return
      // 只打一条精简日志（不打印响应体，避免泄露）
      console.warn(`[api] trace_id=${traceId} path=${path}`)
    },
  })
}

/** 登录后落地页（按 08 §0.1 角色能力；教师/助教 → 全组状态，管理员 → 后台） */
export const landingPathFor = (roleValue: UserRole | null): string => {
  if (roleValue === "ADMIN") return "/dashboard"
  if (roleValue === "ASSISTANT" || roleValue === "TEACHER") return "/coach/overview"
  return "/"
}

export { LOGIN_PATH }
