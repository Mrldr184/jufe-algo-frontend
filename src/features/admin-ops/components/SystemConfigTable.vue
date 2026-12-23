<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.key ?? '')"
    empty-title="还没有系统配置"
    @retry="$emit('refresh')"
  >
    <template #cell-key="{ row }">
      <button
        type="button"
        class="link key mono"
        data-testid="config-key"
        :title="String(row.key ?? '')"
        @click="$emit('edit', String(row.key ?? ''))"
      >
        {{ row.key }}
      </button>
    </template>
    <template #cell-updated="{ row }">
      <span class="mono">{{ formatAuditTime(row.updated_at) }}</span>
    </template>
    <template #cell-updatedBy="{ row }">
      <LongText :text="systemConfigUpdaterText(row)" :title="systemConfigUpdaterTitle(row)" />
    </template>
    <template #cell-actions="{ row }">
      <AppButton
        size="sm"
        variant="ghost"
        data-testid="config-edit"
        @click="$emit('edit', String(row.key ?? ''))"
      >
        编辑
      </AppButton>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 系统配置键表格（W5 ADM/OPS）。
 *
 * 列表响应只有配置摘要（key / updated_at / updated_by 及解析出的姓名、用户名，**不回显 value**），
 * 因此这里天然读不到敏感值；点 key（或「编辑」）才走单键接口取 value。
 * updated_by 为 null 表示系统写入。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatAuditTime, systemConfigUpdaterText, systemConfigUpdaterTitle } from "../format"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ edit: [key: string]; refresh: [] }>()

const columns: TableColumn[] = [
  { key: "key", title: "配置键", primary: true },
  { key: "updated", title: "更新时间", hide: "640" },
  { key: "updatedBy", title: "最后修改者", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "72px" },
]
</script>

<style scoped>
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
.key {
  max-width: 360px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  text-align: left;
  border: 0;
  padding: 0;
  background: transparent;
  font-size: 13px;
}
</style>
