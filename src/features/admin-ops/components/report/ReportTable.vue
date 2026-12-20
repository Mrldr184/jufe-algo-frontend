<template>
  <div class="report-table">
    <AppTable :columns="tableColumns" :rows="allRows" :row-key="rowKey" :row-class="rowClass" />
    <div v-if="canCollapse" class="table-more">
      <AppButton
        size="sm"
        variant="ghost"
        :aria-expanded="expanded"
        data-testid="report-table-toggle"
        @click="expanded = !expanded"
      >
        {{ expanded ? "收起" : `展开全部（${rows.length} 行）` }}
      </AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 通用报告表格：columns/rows 只做契约映射（label→title、首列主列、RIGHT 右对齐）。 */
import { computed, ref, watch } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import type { ReportTableColumn, ReportTableRow } from "../../reportApi"
import { formatCell } from "../../reportFormat"

const PREVIEW_ROWS = 20

const props = defineProps<{
  columns: readonly ReportTableColumn[]
  rows: readonly ReportTableRow[]
}>()

const expanded = ref(false)

watch(
  () => props.rows,
  () => {
    expanded.value = false
  },
)

const tableColumns = computed<TableColumn[]>(() =>
  props.columns.map((column, index) => ({
    key: column.key,
    title: column.label,
    align: column.align === "RIGHT" ? "right" : undefined,
    primary: index === 0,
  })),
)

const allRows = computed<Record<string, unknown>[]>(() =>
  props.rows.map((row) => {
    const mapped: Record<string, unknown> = {}
    props.columns.forEach((column, index) => {
      mapped[column.key] = formatCell(row.cells[index] ?? null)
    })
    return mapped
  }),
)

/* 所有行常驻 DOM：第 21 行起只在屏幕折叠时隐藏（@media screen），打印始终全量。 */
const rowClass = (_row: Record<string, unknown>, index: number): string =>
  index >= PREVIEW_ROWS && !expanded.value ? "report-row--after-preview" : ""

const canCollapse = computed(() => props.rows.length > PREVIEW_ROWS)
const rowKey = (_row: Record<string, unknown>, index: number): string => String(index)
</script>

<style scoped>
.report-table {
  min-width: 0;
}
.table-more {
  display: flex;
  justify-content: center;
  padding-top: var(--sp-3);
}
</style>
