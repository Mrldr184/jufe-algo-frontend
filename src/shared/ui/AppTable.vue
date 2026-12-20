<template>
  <div
    class="table-wrap"
    tabindex="0"
    role="region"
    aria-label="数据表格，可横向滚动"
    :aria-busy="loading ? 'true' : undefined"
    data-testid="table-scroll"
  >
    <table class="table">
      <thead>
        <tr>
          <th
            v-for="col in columns"
            :key="col.key"
            :class="[
              { num: col.align === 'right', 'cell-num': col.align === 'right' },
              col.hide ? 'hide-' + col.hide : undefined,
            ]"
            :style="col.width ? { width: col.width } : undefined"
            scope="col"
            data-testid="data-header"
          >
            {{ col.title }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading && !rows.length">
          <td :colspan="columns.length" class="state">
            <LoadingState :title="loadingText" :height="90" />
          </td>
        </tr>
        <tr v-else-if="error && !loading" data-testid="table-error">
          <td :colspan="columns.length" class="state">
            <ErrorState :title="errorTitle" :message="error" @retry="$emit('retry')" />
          </td>
        </tr>
        <tr v-else-if="!rows.length" data-testid="table-empty">
          <td :colspan="columns.length" class="state">
            <EmptyState
              v-if="!$slots.empty"
              :title="emptyTitle"
              :description="emptyDescription"
              compact
            />
            <EmptyState v-else :title="emptyTitle" :description="emptyDescription">
              <slot name="empty" />
            </EmptyState>
          </td>
        </tr>
        <tr
          v-for="(row, index) in rows"
          v-else
          :key="rowKey(row, index)"
          :class="rowClass ? rowClass(row, index) : undefined"
          data-testid="data-row"
        >
          <td
            v-for="col in columns"
            :key="col.key"
            :class="[
              {
                num: col.align === 'right',
                'cell-num': col.align === 'right',
                'cell-main': col.primary,
              },
              col.hide ? 'hide-' + col.hide : undefined,
            ]"
            data-testid="data-cell"
          >
            <slot :name="'cell-' + col.key" :row="row" :value="row[col.key]" :index="index">
              <span v-if="isEmptyCell(row[col.key])" class="cell-empty">—</span>
              <template v-else>{{ formatCell(row[col.key]) }}</template>
            </slot>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
/**
 * 通用表格（表头 40 / 数据行 44、主标识列与数值列类、五态内嵌）。
 * 只做展示与排序前的占位；排序/分页由页面或 feature hook 负责。
 *
 * 空态：默认 compact 只留标题（既有调用不变）；调用方传具名插槽 #empty 时改用非紧凑空态，
 * 插槽内容渲染在 EmptyState 的动作区（DESIGN_SYSTEM：一句原因 + 一个动作），
 * 标题与说明仍取 empty-title / empty-description。
 *
 * 刷新语义：已有行时 loading 不清空数据、不换成整表加载态，只用 aria-busy 标记刷新中；
 * 首次加载（没有行）才显示 LoadingState。错误态仍按既有语义压过数据行。
 */
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"

export interface TableColumn {
  key: string
  title: string
  align?: "left" | "right"
  /** 主标识列（姓名 / 队名 / 题名）：15px --ink，移动端优先保留 */
  primary?: boolean
  /** 视口以下隐藏该列（配合主列内的次行保留关键信息） */
  hide?: "1200" | "1024" | "860" | "640" | "480"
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
    /** 给数据行加 class（仅屏幕/打印样式钩子，不改变排序或内容） */
    rowClass?: (row: Row, index: number) => string
  }>(),
  {
    loading: false,
    error: "",
    loadingText: "加载中",
    errorTitle: "加载失败",
    emptyTitle: "暂无数据",
    emptyDescription: "",
    rowKey: undefined,
    rowClass: undefined,
  },
)

defineEmits<{ retry: [] }>()

const rowKey = (row: Row, index: number): string | number =>
  props.rowKey ? props.rowKey(row, index) : index

const isEmptyCell = (value: unknown): boolean => value === null || value === undefined

const formatCell = (value: unknown): string => {
  if (isEmptyCell(value)) return "—"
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
  font-size: var(--fs-sm);
}
.table th,
.table td {
  padding: 0 16px;
  border-bottom: 1px solid var(--line-soft);
  text-align: left;
  color: var(--ink-2);
  white-space: nowrap;
}
.table th {
  height: var(--th-h);
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
  color: var(--ink-2);
  background: var(--card-2);
  border-bottom-color: var(--line);
}
.table td {
  height: var(--row-h);
  line-height: var(--lh-sm);
}
.table tbody tr:hover {
  background: var(--card-2);
}
.table .num,
.table .cell-num {
  text-align: right;
  font-weight: var(--fw-num);
  font-variant-numeric: tabular-nums;
}
.table .cell-main {
  color: var(--ink);
  font-size: var(--fs-base);
  line-height: 22px;
  font-weight: var(--fw-body);
}
.table .cell-empty {
  color: var(--ink-3);
}
.table .state {
  padding: 0;
  white-space: normal;
}
@media (max-width: 640px) {
  .table th,
  .table td {
    padding: 0 12px;
  }
}
</style>
