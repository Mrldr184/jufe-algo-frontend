<template>
  <div class="table-wrap" tabindex="0" role="region" aria-label="数据表格，可横向滚动">
    <table class="table">
      <thead>
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            :class="{ num: col.align === 'right' }"
            :style="col.width ? { width: col.width } : undefined"
            scope="col"
          >
            {{ col.title }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading">
          <td :colspan="columns.length" class="state">
            <LoadingState :title="loadingText" :height="90" />
          </td>
        </tr>
        <tr v-else-if="error">
          <td :colspan="columns.length" class="state">
            <ErrorState :title="errorTitle" :message="error" @retry="$emit('retry')" />
          </td>
        </tr>
        <tr v-else-if="!rows.length">
          <td :colspan="columns.length" class="state">
            <EmptyState :title="emptyTitle" :description="emptyDescription" compact />
          </td>
        </tr>
        <tr v-for="(row, index) in rows" v-else :key="rowKey(row, index)">
          <td v-for="col in columns" :key="col.key" :class="{ num: col.align === 'right' }">
            <slot :name="'cell-' + col.key" :row="row" :value="row[col.key]" :index="index">
              {{ formatCell(row[col.key]) }}
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
/**
 * 通用表格（F06；DESIGN_SYSTEM：行高 40–48、数值列右对齐 + .num、五态内嵌）。
 * 只做展示与排序前的占位；排序/分页由页面或 feature hook 负责。
 */
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"

export interface TableColumn {
  key: string
  title: string
  align?: "left" | "right"
  width?: string
}

type Row = Record<string, unknown>

const props = withDefaults(
  defineProps<{
    columns: TableColumn[]
    rows: Row[]
    loading?: boolean
    error?: string
    rowKey?: (row: Row, index: number) => string | number
    loadingText?: string
    errorTitle?: string
    emptyTitle?: string
    emptyDescription?: string
  }>(),
  {
    loading: false,
    error: "",
    loadingText: "加载中",
    errorTitle: "加载失败",
    emptyTitle: "暂无数据",
    emptyDescription: "",
    rowKey: undefined,
  },
)

defineEmits<{ retry: [] }>()

const rowKey = (row: Row, index: number): string | number =>
  props.rowKey ? props.rowKey(row, index) : index

const formatCell = (value: unknown): string => {
  if (value === null || value === undefined) return "—"
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}
</script>

<style scoped>
.table-wrap {
  width: 100%;
  overflow-x: auto;
}
.table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.table th,
.table td {
  height: 40px;
  padding: 0 12px;
  border-bottom: 1px solid var(--line);
  text-align: left;
  color: var(--ink-2);
  white-space: nowrap;
}
.table th {
  font-weight: var(--fw-medium);
  color: var(--ink-3);
}
.table .num {
  text-align: right;
  font-weight: var(--fw-num);
  font-variant-numeric: tabular-nums;
}
.table .state {
  padding: 0;
}
</style>
