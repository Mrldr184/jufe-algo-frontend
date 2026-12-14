/**
 * 后台用户列表状态（W2-18）：筛选 + 游标分页 + 五态。
 *
 * 只做数据编排；不碰 DOM、不发 Toast（页面决定反馈方式）。
 * 教师账号页复用同一 composable，传 fixedRole="TEACHER" 即可。
 */
import { computed, ref } from "vue"
import {
  deleteUser,
  listUsers,
  resetUserPassword,
  type AdminUser,
  type AdminUsersPage,
  type UserRole,
  type UserStatus,
} from "./api"
import {
  hasNextPage,
  hasPrevPage,
  nextCursorOf,
  trailBack,
  trailDepth,
  trailForward,
  trailHasPrev,
  trailReset,
} from "@/shared/utils/cursor"
import type { CursorTrail } from "@/shared/utils/cursor"
import { problemMessage } from "@/shared/api/problem"

export interface UserFilters {
  role?: UserRole
  status?: UserStatus
  keyword?: string
}

export const useAdminUsers = (fixedRole?: UserRole) => {
  const filters = ref<UserFilters>(fixedRole ? { role: fixedRole } : {})
  const rows = ref<AdminUser[]>([])
  const page = ref<AdminUsersPage | null>(null)
  const trail = ref<CursorTrail>(trailReset())
  const loading = ref(false)
  const errorText = ref("")

  const hasNext = computed(() => hasNextPage(page.value))
  const hasPrev = computed(() => trailHasPrev(trail.value) || hasPrevPage(page.value))
  const depth = computed(() => trailDepth(trail.value))
  const keyword = computed(() => (filters.value.keyword ?? "").trim())

  const load = async (cursor?: string): Promise<void> => {
    loading.value = true
    errorText.value = ""
    const query = {
      limit: 20,
      ...(cursor ? { cursor } : {}),
      ...(fixedRole ? { role: fixedRole } : filters.value.role ? { role: filters.value.role } : {}),
      ...(filters.value.status ? { status: filters.value.status } : {}),
      ...(keyword.value ? { keyword: keyword.value } : {}),
    }
    const result = await listUsers(query)
    loading.value = false
    if (result.problem) {
      rows.value = []
      page.value = null
      errorText.value = problemMessage(result.problem)
      return
    }
    rows.value = (result.data?.items ?? []) as AdminUser[]
    page.value = result.data
  }

  /** 首次加载 / 刷新当前页 */
  const refresh = async (): Promise<void> => {
    if (!trail.value.current) {
      await load()
      return
    }
    await load(trail.value.current)
  }

  /**
   * 换筛选：回到第一页。
   * 入参用宽 string 类型（选择框给的是字符串），这里收窄成枚举后再存。
   */
  const applyFilters = async (next: {
    role?: string
    status?: string
    keyword?: string
  }): Promise<void> => {
    const merged: UserFilters = { ...filters.value }
    if ("role" in next) merged.role = (next.role || undefined) as UserRole | undefined
    if ("status" in next) merged.status = (next.status || undefined) as UserStatus | undefined
    if ("keyword" in next) merged.keyword = next.keyword || undefined
    filters.value = merged
    trail.value = trailReset()
    await load()
  }

  const resetFilters = async (): Promise<void> => {
    filters.value = fixedRole ? { role: fixedRole } : {}
    trail.value = trailReset()
    await load()
  }

  const goNext = async (): Promise<void> => {
    const cursor = nextCursorOf(page.value)
    if (!cursor || !page.value?.next) return
    trail.value = trailForward(trail.value, page.value.next)
    await load(cursor)
  }

  const goPrev = async (): Promise<void> => {
    const previous = trailBack(trail.value)
    trail.value = previous
    if (!previous.current) {
      await load()
      return
    }
    const cursor = previous.current.slice(previous.current.indexOf("cursor=") + "cursor=".length)
    await load(cursor)
  }

  /** 重置密码：成功返回一次性临时密码（由页面放进只读弹窗，用完即弃） */
  const resetPassword = async (user: AdminUser): Promise<{ password: string; error: string }> => {
    const result = await resetUserPassword(user.id)
    if (result.problem) return { password: "", error: problemMessage(result.problem) }
    return { password: result.data ?? "", error: "" }
  }

  /**
   * 删除用户（ADMIN；不可逆，页面必须先二次确认）。
   *
   * 成功后刷新当前页；当前页被删空且存在上一页时自动回退一页，避免停在空白页。
   * 404 表示账号已不存在（例如另一管理员刚删过）——页面可刷新把陈旧行去掉。
   * 403（不能删自己 / 其他 ADMIN）与 404 的文案统一走 problemMessage（problem 机制）。
   */
  const removeUser = async (
    user: AdminUser,
  ): Promise<{ ok: boolean; error: string; notFound: boolean }> => {
    const result = await deleteUser(user.id)
    if (result.problem) {
      return {
        ok: false,
        error: problemMessage(result.problem),
        notFound: result.problem.status === 404,
      }
    }
    await refresh()
    if (rows.value.length === 0 && hasPrev.value) await goPrev()
    return { ok: true, error: "", notFound: false }
  }

  return {
    filters,
    rows,
    page,
    loading,
    errorText,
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
  }
}
