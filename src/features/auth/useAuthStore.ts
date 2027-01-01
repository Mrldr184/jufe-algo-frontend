/**
 * 会话 store：登录状态的唯一来源，只持状态与语义，不发请求。
 *
 * - HTTP 全部收在 ./api.ts（请求只在 features/<domain>/api.ts 的分层规则），本文件不碰 client：
 *   传输结果怎么解读是 store 的事 —— 登录失败把 problem 原样交给调用方、探测到 401 视为未登录、
 *   登出无论成败都清空本机会话。将来接入其他登录方式时，api.ts 加传输函数、这里加 action 复用 setSession。
 * - 会话由后端 HttpOnly Cookie 承载（ADR-001），前端只在内存里保留用户摘要与 CSRF token。
 * - ensureInitialized() 并发去重；失败不缓存（可重试）。
 * - must_change_password=true 表示仍在使用 seed / 管理员下发的初始密码：除
 *   「查会话 / 改密 / 登出」外的私有接口会 403 FAILED_PRECONDITION（《用户与登录》 #6），
 *   路由守卫据此把人导向 /me/profile。
 * - 角色：后端返回字符串枚举（STUDENT/ASSISTANT/ADMIN/TEACHER，《权限与可见性》），前端不做编号换算。
 */
import { computed, ref } from "vue"
import { defineStore } from "pinia"
import { configureClient } from "@/shared/api/client"
import { problemMessage, type Problem } from "@/shared/api/problem"
import type { components } from "@/api/gen/types"
import { toast } from "@/shared/utils/toast"
import { createSession, deleteSession, getSession } from "./api"

export type UserRole = components["schemas"]["UserRole"]
export type UserSummary = components["schemas"]["UserSummary"]
export type SessionPayload = components["schemas"]["Session"]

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
  const mustChangePassword = ref(false)
  const initialized = ref(false)
  const loading = ref(false)
  const lastError = ref<Problem | null>(null)

  const isLogin = computed(() => user.value !== null)
  const role = computed<UserRole | null>(() => user.value?.role ?? null)
  const isAdmin = computed(() => role.value === "ADMIN")
  const isAssistant = computed(() => role.value === "ASSISTANT")
  const isTeacher = computed(() => role.value === "TEACHER")
  const isStudent = computed(() => role.value === "STUDENT")
  /** staff = 助教 / 管理员 / 教师（《权限与可见性》 的 staff 口径） */
  const isStaff = computed(() => isAssistant.value || isAdmin.value || isTeacher.value)

  let initPromise: Promise<boolean> | null = null

  const setSession = (payload: SessionPayload): void => {
    user.value = payload.user
    csrfToken.value = payload.csrf_token
    mustChangePassword.value = payload.must_change_password === true
    initialized.value = true
    lastError.value = null
  }

  const clearSession = (): void => {
    user.value = null
    csrfToken.value = null
    mustChangePassword.value = false
  }

  /**
   * 密码登录：失败时 problem 原样返回给表单（不抛异常、不写入会话）。
   * remember 默认 true：true 下发持久 Cookie（关浏览器再开仍登录，最长 30 天）；
   * false 保持会话级 Cookie（关浏览器即失效，公用电脑用这个）。
   */
  const loginWithPassword = async (
    username: string,
    password: string,
    remember = true,
  ): Promise<Problem | null> => {
    loading.value = true
    lastError.value = null
    const { data, problem } = await createSession(username, password, remember)
    loading.value = false
    if (problem || !data) {
      lastError.value = problem
      return problem
    }
    setSession(data)
    return null
  }

  /** 登出：无论成败都算本机已登出（不依赖服务端响应）；非 401 的失败只提示，不阻断 */
  const logout = async (): Promise<void> => {
    const { problem } = await deleteSession()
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
      const { data, problem } = await getSession()
      loading.value = false
      if (problem || !data) {
        // 401 = 未登录（正常态，不算错误）；其他错误记录下来供页面提示
        if (problem && problem.status !== 401) lastError.value = problem
        clearSession()
        initialized.value = true
        return false
      }
      setSession(data)
      return true
    })().finally(() => {
      initPromise = null
    })
    return initPromise
  }

  /** 改密成功后本机会话仍有效，但语义上要求重新登录（全局提示一次） */
  const markPasswordChanged = (): void => {
    mustChangePassword.value = false
  }

  /** 本人改用户名成功后同步会话摘要；其它字段不动 */
  const updateUsername = (username: string): void => {
    if (!user.value) return
    user.value = { ...user.value, username }
  }

  return {
    // state
    user,
    csrfToken,
    mustChangePassword,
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
    loginWithPassword,
    logout,
    ensureInitialized,
    markPasswordChanged,
    updateUsername,
  }
})

/**
 * 把 store 接进 shared/api/client（401 跳登录 + CSRF token 来源）。
 * 由 src/main.ts 在 router 创建后调用一次。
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
      console.warn("[api] trace_id=" + traceId + " path=" + path)
    },
  })
}

/** 登录后落地页（按 《权限与可见性》 角色能力；教师/助教 → 全组状态，管理员 → 后台） */
export const landingPathFor = (roleValue: UserRole | null): string => {
  if (roleValue === "ADMIN") return "/dashboard"
  if (roleValue === "ASSISTANT" || roleValue === "TEACHER") return "/coach/overview"
  return "/"
}

/** 我的资料页（改密/退出入口；must_change_password 时唯一可达的私有页） */
export const PROFILE_PATH = "/me/profile"

export { LOGIN_PATH }
