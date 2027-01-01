import { computed, reactive, ref } from "vue"
import type { AdminUser } from "./api"
import { useAdminUsers } from "./useAdminUsers"
import { useAuthStore } from "@/shared/stores/auth"
import { toast } from "@/shared/utils/toast"

/** 「用户管理」页签：列表、筛选、重置密码与删除用户确认。 */
export function useUsersRosterUsers() {
  const auth = useAuthStore()
  const canDelete = computed(() => auth.isAdmin)
  const {
    filters,
    rows,
    loading,
    errorText,
    forbidden: usersForbidden,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyFilters,
    resetFilters,
    goNext,
    goPrev,
    resetPassword,
    removeUser,
  } = useAdminUsers()

  const authForbidden = ref(false)
  const userEditOpen = ref(false)
  const userEditing = ref<AdminUser | null>(null)
  const pwdOpen = ref(false)
  const tempPassword = ref("")
  const userDeleteOpen = ref(false)
  const userDeleteBusy = ref(false)
  const userDeleteTarget = ref<AdminUser | null>(null)

  const forbidden = computed(() => usersForbidden.value || authForbidden.value)

  const userDeleteMessage = computed(() => {
    const user = userDeleteTarget.value
    if (!user) return ""
    const who = user.name ? user.name + "（" + user.username + "）" : user.username
    return (
      "确定删除用户「" +
      who +
      "」吗？\n" +
      "此操作不可逆：账号将无法登录且无法恢复，并清除该用户在团队、班级、OJ 绑定、" +
      "提交记录、文化互动等处的数据；审计日志保留。"
    )
  })

  const openUserEdit = (user: AdminUser): void => {
    userEditing.value = user
    userEditOpen.value = true
  }

  const askReset = async (user: AdminUser): Promise<void> => {
    const result = await resetPassword(user)
    if (result.error) {
      if (result.error.includes("无权限")) authForbidden.value = true
      toast.error(result.error)
      return
    }
    tempPassword.value = result.password
    pwdOpen.value = true
  }

  /** 打开删除确认（再次校验角色：隐藏按钮不是权限） */
  const askUserDelete = (user: AdminUser): void => {
    if (!canDelete.value) return
    userDeleteTarget.value = user
    userDeleteOpen.value = true
  }

  const closeUserDelete = (): void => {
    if (userDeleteBusy.value) return
    userDeleteOpen.value = false
    userDeleteTarget.value = null
  }

  /** 二次确认后真正删除；403/404 等错误统一用 problem 的 detail/code 文案 toast */
  const confirmUserDelete = async (): Promise<void> => {
    const target = userDeleteTarget.value
    if (!target || userDeleteBusy.value) return
    userDeleteBusy.value = true
    const result = await removeUser(target)
    userDeleteBusy.value = false
    if (!result.ok) {
      toast.error(result.error)
      // 账号已不存在（例如另一位管理员刚删过）：刷新把陈旧行去掉，弹窗保留展示原因
      if (result.notFound) void refresh()
      return
    }
    userDeleteOpen.value = false
    userDeleteTarget.value = null
    toast.success("已删除用户")
  }

  /** 关闭一次性密码弹窗：立刻从内存清掉密码（只展示一次） */
  const closePasswordDialog = (): void => {
    pwdOpen.value = false
    tempPassword.value = ""
  }

  const closeUserEdit = (): void => {
    userEditOpen.value = false
  }

  const onUserSaved = (): void => {
    userEditOpen.value = false
    toast.success("已保存")
    void refresh()
  }

  // 首次进入才请求；成功/失败都只发一次，页内刷新按钮负责重试
  let load: Promise<void> | null = null
  const ensure = async (): Promise<void> => {
    if (!load) load = refresh()
    await load
  }

  return reactive({
    canDelete,
    filters,
    rows,
    loading,
    errorText,
    forbidden,
    hasNext,
    hasPrev,
    depth,
    refresh,
    applyFilters,
    resetFilters,
    goNext,
    goPrev,
    userEditOpen,
    userEditing,
    closeUserEdit,
    pwdOpen,
    tempPassword,
    userDeleteOpen,
    userDeleteBusy,
    userDeleteMessage,
    openUserEdit,
    askReset,
    askUserDelete,
    closeUserDelete,
    confirmUserDelete,
    closePasswordDialog,
    onUserSaved,
    ensure,
  })
}

export type UsersRosterUsersContext = ReturnType<typeof useUsersRosterUsers>
