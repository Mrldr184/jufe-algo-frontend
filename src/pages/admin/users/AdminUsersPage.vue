<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法进入用户管理。" />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <div class="card">
        <div class="card-b">
          <UserFilterBar
            :filters="filters"
            :loading="loading"
            @update:filters="applyFilters"
            @refresh="refresh"
            @reset="resetFilters"
          />
        </div>
      </div>

      <div class="card">
        <div class="card-b">
          <AdminUsersTable
            :rows="rows as unknown as Record<string, unknown>[]"
            :loading="loading"
            :error="errorText"
            :can-delete="canDelete"
            @refresh="refresh"
            @edit="openEdit"
            @reset="askReset"
            @delete="askDelete"
          />
          <CursorPager
            :has-prev="hasPrev"
            :has-next="hasNext"
            :depth="depth"
            :disabled="loading"
            @prev="goPrev"
            @next="goNext"
          />
        </div>
      </div>
    </template>

    <UserEditDialog :open="editOpen" :user="editing" @close="editOpen = false" @saved="onSaved" />
    <TempPasswordDialog :open="pwdOpen" :password="tempPassword" @close="closePasswordDialog" />
    <ConfirmDialog
      :open="deleteOpen"
      title="删除用户（不可逆）"
      :message="deleteMessage"
      confirm-text="确认删除"
      danger
      :busy="deleteBusy"
      @confirm="confirmDelete"
      @cancel="closeDelete"
    />
  </section>
</template>

<script setup lang="ts">
/**
 * 后台用户管理（W2-18）。
 *
 * 权限：ADMIN 才显示入口，但**不把隐藏当权限** —— 接口 403 时按「无权限」五态呈现。
 * 重置密码：临时密码只展示一次，关闭弹窗即清空内存中的值。
 * 删除用户（W7-R23，契约 deleteUser）：仅 ADMIN 显示；二次确认写明不可逆
 * （软删 + 8 个业务域数据清除 + 无恢复入口）；成功后刷新列表。
 */
import { computed, onMounted, ref } from "vue"
import {
  AdminUsersTable,
  TempPasswordDialog,
  UserEditDialog,
  UserFilterBar,
  useAdminUsers,
  type AdminUser,
} from "@/features/admin-users"
import { useAuthStore } from "@/shared/stores/auth"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "用户管理" }]

const auth = useAuthStore()
const canDelete = computed(() => auth.isAdmin)

const {
  filters,
  rows,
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
} = useAdminUsers()

const forbidden = ref(false)
const editOpen = ref(false)
const editing = ref<AdminUser | null>(null)
const pwdOpen = ref(false)
const tempPassword = ref("")
const deleteOpen = ref(false)
const deleteBusy = ref(false)
const deleteTarget = ref<AdminUser | null>(null)

const deleteMessage = computed(() => {
  const user = deleteTarget.value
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

const openEdit = (user: AdminUser): void => {
  editing.value = user
  editOpen.value = true
}

const askReset = async (user: AdminUser): Promise<void> => {
  const result = await resetPassword(user)
  if (result.error) {
    if (result.error.includes("无权限")) forbidden.value = true
    toast.error(result.error)
    return
  }
  tempPassword.value = result.password
  pwdOpen.value = true
}

/** 打开删除确认（再次校验角色：隐藏按钮不是权限） */
const askDelete = (user: AdminUser): void => {
  if (!canDelete.value) return
  deleteTarget.value = user
  deleteOpen.value = true
}

const closeDelete = (): void => {
  if (deleteBusy.value) return
  deleteOpen.value = false
  deleteTarget.value = null
}

/** 二次确认后真正删除；403/404 等错误统一用 problem 的 detail/code 文案 toast */
const confirmDelete = async (): Promise<void> => {
  const target = deleteTarget.value
  if (!target || deleteBusy.value) return
  deleteBusy.value = true
  const result = await removeUser(target)
  deleteBusy.value = false
  if (!result.ok) {
    toast.error(result.error)
    // 账号已不存在（例如另一位管理员刚删过）：刷新把陈旧行去掉，弹窗保留展示原因
    if (result.notFound) void refresh()
    return
  }
  deleteOpen.value = false
  deleteTarget.value = null
  toast.success("已删除用户")
}

/** 关闭一次性密码弹窗：立刻从内存清掉密码（只展示一次） */
const closePasswordDialog = (): void => {
  pwdOpen.value = false
  tempPassword.value = ""
}

const onSaved = (): void => {
  editOpen.value = false
  toast.success("已保存")
  void refresh()
}

onMounted(() => {
  void refresh()
})
</script>

<style scoped></style>
