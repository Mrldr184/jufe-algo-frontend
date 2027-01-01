<template>
  <AppTable
    :columns="columns"
    :rows="tableRows"
    :loading="loading"
    :error="error"
    :row-key="(row) => String(row.user_id ?? '')"
    empty-title="还没有成员"
    empty-description="通过入队申请后，成员会出现在这里"
    @retry="$emit('retry')"
  >
    <template #cell-member="{ row }">
      <div class="member-cell">
        <UserLink
          :user-id="String(row.user_id ?? '')"
          :name="String(row.name ?? '')"
          :username="String(row.username ?? '')"
        />
        <span class="muted">@{{ row.username }}</span>
      </div>
      <span class="cell-sub only-640">{{ teamRoleLabel(row.role) }}</span>
    </template>
    <template #cell-role="{ row }">
      <span class="st" :class="row.role === 'LEADER' ? 'ok' : 'none'">
        {{ teamRoleLabel(row.role) }}
      </span>
    </template>
    <template #cell-joined="{ row }">
      <span class="muted">{{ formatTeamDate(String(row.joined_at ?? "")) }}</span>
    </template>
    <template #cell-actions="{ row }">
      <div class="acts">
        <template v-if="canGovern">
          <span v-if="row.role === 'LEADER'" class="muted">组长不可移出</span>
          <template v-else>
            <AppButton
              v-if="allowTransfer"
              size="sm"
              variant="ghost"
              data-testid="transfer-member"
              @click="$emit('transfer', asMember(row))"
            >
              转让队长
            </AppButton>
            <AppButton
              size="sm"
              variant="ghost"
              class="text-danger"
              data-testid="kick-member"
              @click="$emit('kick', asMember(row))"
            >
              移出
            </AppButton>
          </template>
        </template>
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 团队成员表：只展示契约字段 username/name/role/joined_at，
 * **不展示学号与邮箱**（《权限与可见性》；契约本身也不返回）。
 * 组长的行不提供「移出」（后端同样 409，需先转让或解散）。
 * 操作列只在有治理能力时出现（普通成员的只读视图没有操作列）。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import UserLink from "@/shared/ui/UserLink.vue"
import { formatTeamDate, teamRoleLabel } from "../format"
import type { TeamMember } from "../api"

const props = withDefaults(
  defineProps<{
    rows: TeamMember[]
    loading?: boolean
    error?: string
    canGovern?: boolean
    allowTransfer?: boolean
  }>(),
  {
    loading: false,
    error: "",
    canGovern: false,
    allowTransfer: true,
  },
)

defineEmits<{
  retry: []
  kick: [member: TeamMember]
  transfer: [member: TeamMember]
}>()

const columns = computed<TableColumn[]>(() => {
  const base: TableColumn[] = [
    { key: "member", title: "成员", primary: true },
    { key: "role", title: "队内角色", width: "96px", hide: "640" },
    { key: "joined", title: "加入时间", width: "120px", hide: "640" },
  ]
  if (props.canGovern) {
    base.push({ key: "actions", title: "操作", align: "right", width: "200px" })
  }
  return base
})

const tableRows = computed(() => props.rows as unknown as Record<string, unknown>[])
const asMember = (row: Record<string, unknown>): TeamMember => row as unknown as TeamMember
</script>

<style scoped>
.member-cell {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
  .member-cell {
    flex-wrap: wrap;
  }
}
</style>
