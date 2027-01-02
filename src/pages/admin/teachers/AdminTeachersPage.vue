<template>
  <section class="page">
    <NoPermission v-if="forbidden" description="当前账号不是管理员，无法进入教师账号管理。" />

    <template v-else>
      <PageHeader :crumbs="crumbs" />

      <div class="card" data-testid="teachers-filter-card">
        <div class="card-b">
          <UserFilterBar
            :filters="filters"
            :loading="loading"
            fixed-role="TEACHER"
            @update:filters="applyFilters"
            @refresh="refresh"
            @reset="resetFilters"
          />
        </div>
      </div>

      <div class="card">
        <AdminUsersTable
          :rows="rows as unknown as Record<string, unknown>[]"
          :loading="loading"
          :error="errorText"
          empty-title="还没有教师账号"
          empty-description="教师用邀请码自助注册后会出现在这里"
          @refresh="refresh"
          @edit="openEdit"
          @reset="askReset"
        />
        <div class="card-foot">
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
  </section>
</template>

<script setup lang="ts">
/**
 * 后台教师账号：固定 role=TEACHER 的用户列表。
 *
 * 与用户管理共用 composable / 表格 / 弹窗，只是固定角色并换了空态文案；
 * 禁用/启用即把 status 改成 DISABLED/ACTIVE（走同一个 PATCH）。
 */
import { onMounted, ref } from "vue"
import {
  AdminUsersTable,
  TempPasswordDialog,
  UserEditDialog,
  UserFilterBar,
  useAdminUsers,
  type AdminUser,
} from "@/features/admin-users"
import CursorPager from "@/shared/ui/CursorPager.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import { toast } from "@/shared/utils/toast"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "教师账号" }]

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
} = useAdminUsers("TEACHER")

const forbidden = ref(false)
const editOpen = ref(false)
const editing = ref<AdminUser | null>(null)
const pwdOpen = ref(false)
const tempPassword = ref("")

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
