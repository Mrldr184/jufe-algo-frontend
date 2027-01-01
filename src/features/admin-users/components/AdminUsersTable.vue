<template>
  <div class="table-block">
    <AppTable
      :columns="columns"
      :rows="rows"
      :loading="loading"
      :error="error"
      :row-key="(row) => String(row.id ?? '')"
      :empty-title="emptyTitle"
      :empty-description="emptyDescription"
      @retry="$emit('refresh')"
    >
      <template #cell-username="{ row }">
        <span class="username-cell">
          <UserLink
            :user-id="String(row.id ?? '')"
            :name="String(row.name ?? '')"
            :username="String(row.username ?? '')"
            :avatar-url="String(row.avatar_url ?? '')"
            mode="avatar"
          />
          <LongText :text="String(row.username ?? '')" />
        </span>
        <span class="cell-sub only-640">
          {{ String(row.name ?? "") || "—" }} · {{ userRoleLabel(row.role) }} ·
          {{ statusText(row.status) }}
        </span>
      </template>
      <template #cell-name="{ row }">
        <LongText :text="String(row.name ?? '') || '—'" />
      </template>
      <template #cell-role="{ row }">
        <span class="role" data-testid="user-role" :data-role="row.role">{{
          userRoleLabel(row.role)
        }}</span>
      </template>
      <template #cell-status="{ row }">
        <span
          class="st"
          :class="statusTone(row.status)"
          data-testid="user-status"
          :data-status="row.status"
          >{{ statusText(row.status) }}</span
        >
      </template>
      <template #cell-actions="{ row }">
        <div class="acts">
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="edit-user"
            @click="$emit('edit', asUser(row))"
            >设置</AppButton
          >
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="reset-password"
            @click="$emit('reset', asUser(row))"
            >重置密码</AppButton
          >
          <AppButton
            v-if="canDelete && deletable(row)"
            size="sm"
            variant="ghost"
            class="text-danger"
            data-testid="delete-user"
            @click="$emit('delete', asUser(row))"
            >删除</AppButton
          >
        </div>
      </template>
    </AppTable>
  </div>
</template>

<script setup lang="ts">
/**
 * 后台用户表格。
 *
 * 学号（student_id）不展示：后台不允许改（422），展示也没有操作价值。
 * User（列表）没有班级字段，因此不设“行政班”列；姓名由名单导入决定，后台不可改。
 *
 * 删除用户只对 ADMIN 可见（canDelete，由页面从 auth.isAdmin 传入），且隐藏 ADMIN 目标行：
 * 后端明确 403（不能删自己 / 其他 ADMIN），前端不给必然失败的操作入口。
 * 删除必须由父页面弹二次确认（不可逆），本组件只派发 delete 事件。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import UserLink from "@/shared/ui/UserLink.vue"
import { statusText, statusTone } from "@/shared/utils/adminLabels"
import { userRoleLabel } from "@/shared/utils/role"
import type { AdminUser } from "../api"

const props = withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    error?: string
    emptyTitle?: string
    emptyDescription?: string
    /** 仅 ADMIN 为 true；false 时不渲染任何删除入口（教师账号页保持只读） */
    canDelete?: boolean
  }>(),
  {
    loading: false,
    error: "",
    emptyTitle: "没有匹配的用户",
    emptyDescription: "换个筛选条件，或确认名单/账号是否已创建",
    canDelete: false,
  },
)

defineEmits<{
  refresh: []
  edit: [user: AdminUser]
  reset: [user: AdminUser]
  delete: [user: AdminUser]
}>()

const columns: TableColumn[] = [
  { key: "username", title: "用户名", primary: true },
  { key: "name", title: "姓名", hide: "640" },
  { key: "role", title: "角色", hide: "640" },
  { key: "status", title: "状态", width: "76px", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "216px" },
]

const asUser = (row: Record<string, unknown>): AdminUser => row as unknown as AdminUser
/** 后端不允许删除 ADMIN 账号（含自己），这一行不给删除按钮 */
const deletable = (row: Record<string, unknown>): boolean => String(row.role ?? "") !== "ADMIN"
void props
</script>

<style scoped>
.table-block {
  width: 100%;
}
.username-cell {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  max-width: 100%;
}
.acts {
  display: flex;
  flex-wrap: nowrap;
  justify-content: flex-end;
  gap: 4px;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
