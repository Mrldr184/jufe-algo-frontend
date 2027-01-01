<template>
  <section class="card" data-testid="roster-log-list">
    <div class="card-h">
      <div class="card-t">导入日志</div>
      <div class="card-s">每次导入一条记录；解析失败也会留一条失败日志</div>
    </div>
    <div class="card-b">
      <div class="filters">
        <label class="fld">
          <span>名单类型</span>
          <select
            :value="query.kind ?? ''"
            data-testid="roster-kind-filter"
            @change="setKind(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部类型</option>
            <option value="ADMIN">行政班名单</option>
            <option value="ELECTIVE">选课班名单</option>
          </select>
        </label>
        <label class="fld">
          <span>状态</span>
          <select
            :value="query.status ?? ''"
            data-testid="roster-status-filter"
            @change="setStatus(($event.target as HTMLSelectElement).value)"
          >
            <option value="">全部状态</option>
            <option value="SUCCEEDED">成功</option>
            <option value="FAILED">失败</option>
          </select>
        </label>
        <div class="acts">
          <AppButton
            size="sm"
            :disabled="loading"
            data-testid="roster-refresh"
            @click="$emit('refresh')"
          >
            刷新
          </AppButton>
        </div>
      </div>

      <AppTable
        :columns="columns"
        :rows="rows"
        :loading="loading"
        :error="error"
        :row-key="(row) => String(row.id ?? '')"
        empty-title="还没有导入记录"
        empty-description="上传名单后，这里会显示每一次导入的结果"
        @retry="$emit('refresh')"
      >
        <template #cell-created_at="{ row }">
          {{ formatMonthDayTime(row.created_at) }}
        </template>
        <template #cell-kind="{ row }">
          <span data-testid="roster-log-kind" :data-kind="String(row.kind ?? '')">{{
            rosterKindText(row.kind)
          }}</span>
          <span class="cell-sub only-640">{{ String(row.file_name ?? "") }}</span>
        </template>
        <template #cell-file_name="{ row }">
          <LongText :text="String(row.file_name ?? '')" />
        </template>
        <template #cell-total_rows="{ row }">
          <span class="num-ish">{{ row.total_rows ?? 0 }}&nbsp;</span>
        </template>
        <template #cell-inserted_rows="{ row }">
          <span class="num-ish">{{ row.inserted_rows ?? 0 }}&nbsp;</span>
        </template>
        <template #cell-updated_rows="{ row }">
          <span class="num-ish">{{ row.updated_rows ?? 0 }}&nbsp;</span>
        </template>
        <template #cell-unchanged_rows="{ row }">
          <span class="num-ish">{{ row.unchanged_rows ?? 0 }}&nbsp;</span>
        </template>
        <template #cell-status="{ row }">
          <span
            class="st"
            :class="rosterStatusTone(row.status)"
            data-testid="roster-log-status"
            :data-status="String(row.status ?? '')"
          >
            {{ rosterStatusText(row.status) }}
          </span>
        </template>
        <template #cell-error_message="{ row }">
          <LongText :text="String(row.error_message ?? '') || '—'" />
        </template>
      </AppTable>

      <CursorPager
        :has-prev="hasPrev"
        :has-next="hasNext"
        :depth="depth"
        :disabled="loading"
        @prev="$emit('prev')"
        @next="$emit('next')"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 导入日志表：时间/类型/文件/计数/状态/失败原因；kind + status 过滤；游标分页。
 * 失败原因可能很长（文件名+行号+学号），用 LongText 单行省略 + title。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { rosterKindText, rosterStatusText, rosterStatusTone } from "@/shared/utils/adminLabels"
import type { RosterQuery } from "../api"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    query: RosterQuery
    loading?: boolean
    error?: string
    hasPrev: boolean
    hasNext: boolean
    depth: number
  }>(),
  { loading: false, error: "" },
)

const emit = defineEmits<{
  "update:query": [query: RosterQuery]
  refresh: []
  prev: []
  next: []
}>()

const columns: TableColumn[] = [
  { key: "created_at", title: "时间", width: "120px" },
  { key: "kind", title: "类型", primary: true, width: "112px" },
  { key: "file_name", title: "文件", hide: "640" },
  { key: "total_rows", title: "总数", align: "right", width: "64px", hide: "640" },
  { key: "inserted_rows", title: "新增", align: "right", width: "64px", hide: "640" },
  { key: "updated_rows", title: "更新", align: "right", width: "64px", hide: "640" },
  { key: "unchanged_rows", title: "未变", align: "right", width: "64px", hide: "640" },
  { key: "status", title: "状态", width: "88px" },
  { key: "error_message", title: "失败原因", hide: "640" },
]

const setKind = (kind: string): void =>
  emit("update:query", { kind: (kind || undefined) as RosterQuery["kind"] })
const setStatus = (status: string): void =>
  emit("update:query", { status: (status || undefined) as RosterQuery["status"] })
</script>

<style scoped>
.card-b {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.filters {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}
.fld {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-2);
  min-width: 150px;
}
select {
  height: 34px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink);
  font-family: var(--font);
  font-size: 13px;
}
.acts {
  display: flex;
  gap: 8px;
}
.num-ish {
  font-variant-numeric: tabular-nums;
  font-size: var(--fs-xs);
  color: var(--ink-2);
}
:deep(.table) {
  table-layout: fixed;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
