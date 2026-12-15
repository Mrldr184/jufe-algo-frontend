<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="error"
    :row-key="(row) => String(row.id ?? '')"
    empty-title="还没有班级"
    empty-description="导入名单会自动建班；也可以手动新建"
    @retry="$emit('refresh')"
  >
    <template #cell-name="{ row }">
      <LongText :text="String(row.name ?? '')" />
      <span class="cell-sub only-640">
        {{ classTypeText(row.type) }} · {{ String(row.college ?? "") || "—" }} ·
        {{ row.member_count ?? 0 }} 人
      </span>
    </template>
    <template #cell-type="{ row }">{{ classTypeText(row.type) }}</template>
    <template #cell-status="{ row }">
      <span class="st" :class="row.status === 'ACTIVE' ? 'ok' : 'none'">
        {{ classStatusText(row.status) }}
      </span>
    </template>
    <template #cell-memberCount="{ row }">
      <span class="member-count">{{ row.member_count ?? 0 }}</span>
    </template>
    <template #cell-college="{ row }">
      <LongText :text="String(row.college ?? '') || '—'" />
    </template>
    <template #cell-actions="{ row }">
      <div class="acts">
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="members-class"
          @click="$emit('members', asClass(row))"
        >
          成员
        </AppButton>
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="edit-class"
          @click="$emit('edit', asClass(row))"
        >
          改名
        </AppButton>
        <AppButton
          v-if="row.status === 'ACTIVE'"
          size="sm"
          variant="ghost"
          data-testid="archive-class"
          @click="$emit('archive', asClass(row))"
        >
          归档
        </AppButton>
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/** 班级表格（W2-18）：成员数用于「有成员禁删」的可见提示 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { classStatusText, classTypeText } from "@/shared/utils/adminLabels"
import type { AdminClass } from "../api"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    error?: string
  }>(),
  { loading: false, error: "" },
)

defineEmits<{
  refresh: []
  members: [row: AdminClass]
  edit: [row: AdminClass]
  archive: [row: AdminClass]
}>()

const columns: TableColumn[] = [
  { key: "name", title: "班级名称", primary: true },
  { key: "type", title: "类型", hide: "640" },
  { key: "status", title: "状态", width: "76px" },
  { key: "memberCount", title: "成员数", align: "right", width: "80px", hide: "640" },
  { key: "college", title: "学院", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "172px" },
]

const asClass = (row: Record<string, unknown>): AdminClass => row as unknown as AdminClass
</script>

<style scoped>
.acts {
  display: flex;
  justify-content: flex-end;
  gap: 4px;
}
.member-count {
  font-variant-numeric: tabular-nums;
  color: var(--ink-2);
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
