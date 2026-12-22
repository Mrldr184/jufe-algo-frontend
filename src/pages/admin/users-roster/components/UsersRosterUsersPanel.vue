<template>
  <div class="card">
    <div class="card-b">
      <UserFilterBar
        :filters="ctx.filters"
        :loading="ctx.loading"
        @update:filters="ctx.applyFilters"
        @refresh="ctx.refresh"
        @reset="ctx.resetFilters"
      />
    </div>
  </div>

  <div class="card">
    <div class="card-b">
      <AdminUsersTable
        :rows="ctx.rows as unknown as Record<string, unknown>[]"
        :loading="ctx.loading"
        :error="ctx.errorText"
        :can-delete="ctx.canDelete"
        @refresh="ctx.refresh"
        @edit="ctx.openUserEdit"
        @reset="ctx.askReset"
        @delete="ctx.askUserDelete"
      />
      <CursorPager
        :has-prev="ctx.hasPrev"
        :has-next="ctx.hasNext"
        :depth="ctx.depth"
        :disabled="ctx.loading"
        @prev="ctx.goPrev"
        @next="ctx.goNext"
      />
    </div>
  </div>

  <UserEditDialog
    :open="ctx.userEditOpen"
    :user="ctx.userEditing"
    @close="ctx.closeUserEdit()"
    @saved="ctx.onUserSaved"
  />
  <TempPasswordDialog
    :open="ctx.pwdOpen"
    :password="ctx.tempPassword"
    @close="ctx.closePasswordDialog"
  />
  <ConfirmDialog
    :open="ctx.userDeleteOpen"
    title="删除用户（不可逆）"
    :message="ctx.userDeleteMessage"
    confirm-text="确认删除"
    danger
    :busy="ctx.userDeleteBusy"
    @confirm="ctx.confirmUserDelete"
    @cancel="ctx.closeUserDelete"
  />
</template>

<script setup lang="ts">
import {
  AdminUsersTable,
  TempPasswordDialog,
  UserEditDialog,
  UserFilterBar,
} from "@/features/admin-users"
import ConfirmDialog from "@/shared/ui/ConfirmDialog.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import type { UsersRosterUsersContext } from "../useUsersRosterUsers"

defineProps<{ ctx: UsersRosterUsersContext }>()
</script>
