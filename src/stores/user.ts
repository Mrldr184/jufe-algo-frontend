import { computed, ref } from "vue"
import { defineStore } from "pinia"
import type { User } from "@/utils/type"
import API, { type UserAuthMeData } from "@/utils/api"
import Toast from "@/utils/toast"
import { isAdminRole, isCoachRole, isTeacherRole } from "@/utils/role"

/** /auth/me 只返回基础资料，先用它兜底构造 User，再异步补全 spiders/links */
const toUserProfile = (payload: UserAuthMeData): User => ({
  avatar: payload.avatar || "",
  email: payload.email || "",
  emailEnabled: payload.emailEnabled,
  groupId: String(payload.groupId ?? ""),
  name: payload.name || "",
  roleId: Number(payload.roleId) || 0,
  spiders: [],
  links: { AtCoder: "", CodeForces: "", NowCoder: "", LuoGu: "", LeetCode: "", QOJ: "" },
  userId: Number(payload.userId),
  username: payload.username || "",
})

export const useUserStore = defineStore("user", () => {
  // 登录态以 GET /api/user/auth/me 的结果为准，不再依赖 localStorage 里的 JWT
  const isLogin = ref(false)
  const isAdmin = ref(false)
  const isCoach = ref(false)
  const isTeacher = ref(false)
  const info = ref<User | null>(null)
  const authUser = ref<UserAuthMeData | null>(null)

  const userId = computed(() => Number(authUser.value?.userId || info.value?.userId || 0))
  const roleId = computed(() => Number(authUser.value?.roleId ?? info.value?.roleId ?? 0))

  // ensureInitialized 并发去重：同一时刻只允许一个 /auth/me 探测
  let initPromise: Promise<boolean> | null = null
  let initialized = false

  /** 清空本地登录态（401 拦截器与退出登录共用） */
  function clearSession(): void {
    isLogin.value = false
    isAdmin.value = false
    isCoach.value = false
    isTeacher.value = false
    info.value = null
    authUser.value = null
    initialized = false
  }

  function applyAuthUser(payload: UserAuthMeData) {
    authUser.value = payload
    isLogin.value = true
    // 角色编号口径见 @/utils/role：0=学生、1=助教、2=管理员、3=教师
    isAdmin.value = isAdminRole(payload.roleId)
    isCoach.value = isCoachRole(payload.roleId)
    isTeacher.value = isTeacherRole(payload.roleId)
    info.value = toUserProfile(payload)
  }

  /** 重新拉取完整用户资料（spiders/links/email 等），供资料页与更新接口复用 */
  async function refreshProfile(): Promise<void> {
    const id = userId.value
    if (!id) return
    const response = await API.user.profile.getById(id)
    if (response.success) {
      info.value = response.data
    }
  }

  /**
   * 初始化登录态：调用 GET /api/user/auth/me（并发去重）。
   * 失败时不缓存失败结果，下次调用会重新探测（可重试）。
   */
  async function ensureInitialized(force = false): Promise<boolean> {
    if (!force && initialized) return isLogin.value
    if (initPromise) return initPromise

    initPromise = (async () => {
      const response = await API.user.auth.me()
      if (!response.success || !response.data) {
        clearSession()
        return false
      }
      applyAuthUser(response.data)
      await refreshProfile()
      initialized = isLogin.value
      return isLogin.value
    })()
      .catch(() => {
        clearSession()
        return false
      })
      .finally(() => {
        initPromise = null
      })

    return initPromise
  }

  /** 退出登录：调用 POST /api/user/auth/logout 销毁服务端会话，清空 store 后跳 /login */
  async function logout(): Promise<void> {
    const response = await API.user.auth.logout()
    clearSession()
    if (!response.success) {
      Toast.error(response.message || "退出登录失败")
    }
    const { default: router } = await import("@/router")
    if (router.currentRoute.value.name !== "Login") {
      await router.replace({ path: "/login" })
    }
  }

  return {
    isLogin,
    isAdmin,
    isCoach,
    isTeacher,
    info,
    authUser,
    userId,
    roleId,
    clearSession,
    ensureInitialized,
    refreshProfile,
    logout,
  }
})
