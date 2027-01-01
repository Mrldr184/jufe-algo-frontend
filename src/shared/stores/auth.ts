/**
 * 认证 store：会话状态的唯一来源。
 *
 * - 为什么传输层注入：store 属于 shared（底层），不能 import features；而请求只允许出现在
 *   features/<domain>/api.ts。于是 store 只声明它需要的会话接口（SessionApi），由组合根
 *   （src/main.ts）启动时把 features/auth/api.ts 的实现装进来。未注入就发起会话请求属于
 *   组合根漏接线，直接抛错（与后端缺依赖即 panic 一致），不静默降级。
 * - 传输结果怎么解读是 store 的事：登录失败把 problem 原样交给调用方、探测到 401 视为未登录、
 *   登出无论成败都清空本机会话。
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
import type { ApiResult } from "@/shared/api/call"
import { problemMessage, type Problem } from "@/shared/api/problem"
import { toast } from "@/shared/utils/toast"

/** 角色字符串枚举（后端 UserRole，《权限与可见性》）；前端不做编号换算 */
export type UserRole = "STUDENT" | "ASSISTANT" | "ADMIN" | "TEACHER"

/** 当前登录用户摘要（不含邮箱/密码哈希等敏感字段） */
export interface UserSummary {
  id: string
  username: string
  name: string
  role: UserRole
  /** 10 位学号；管理员/教师等未绑定学号时为 null */
  student_id?: string | null
  /** 头像地址；空串表示未设置 */
  avatar_url?: string
}

/** 会话载荷：用户摘要 + 不安全方法回传的 CSRF token + 是否必须先改密 */
export interface SessionPayload {
  user: UserSummary
  csrf_token: string
  must_change_password: boolean
}

/** 会话接口的统一结果：沿用 shared/api 的 ApiResult（成功数据或 problem，二者互斥） */
export type { ApiResult }

/**
 * 会话端口：store 只依赖这三个动作，不关心背后是 HTTP 还是别的传输。
 * 实现见 features/auth/api.ts 的 sessionApi，由组合根经 installAuthApi 注入。
 */
export interface SessionApi {
  createSession(
    username: string,
    password: string,
    remember: boolean,
  ): Promise<ApiResult<SessionPayload>>
  getSession(): Promise<ApiResult<SessionPayload>>
  deleteSession(): Promise<ApiResult<null>>
}

let sessionApi: SessionApi | null = null

/** 组合根在首次会话请求前注入实现；只锁 store 语义的测试注入内存假实现 */
export const installAuthApi = (api: SessionApi): void => {
  sessionApi = api
}

/** 未注入就发会话请求 = 组合根漏接线：直接抛错，不静默降级 */
const requireSessionApi = (): SessionApi => {
  if (!sessionApi) {
    throw new Error("auth store：会话接口未注入，启动时必须先调用 installAuthApi()")
  }
  return sessionApi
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
   * remember 默认 true（ADR-030）：true 下发持久 Cookie（关浏览器再开仍登录，最长 30 天）；
   * false 保持会话级 Cookie（关浏览器即失效，公用电脑用这个）。
   */
  const loginWithPassword = async (
    username: string,
    password: string,
    remember = true,
  ): Promise<Problem | null> => {
    const api = requireSessionApi()
    loading.value = true
    lastError.value = null
    const { data, problem } = await api.createSession(username, password, remember)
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
    const api = requireSessionApi()
    const { problem } = await api.deleteSession()
    clearSession()
    initialized.value = true
    if (problem && problem.status !== 401) {
      toast.error(problemMessage(problem))
    }
  }

  /** 恢复会话：并发去重；force=true 时强制重新探测 */
  const ensureInitialized = async (force = false): Promise<boolean> => {
    if (!force && initialized.value) return isLogin.value
    const api = requireSessionApi()
    if (initPromise) return initPromise
    loading.value = true
    initPromise = (async () => {
      const { data, problem } = await api.getSession()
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
