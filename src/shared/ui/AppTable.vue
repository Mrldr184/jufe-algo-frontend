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
        <template v-if="loading && !rows.length">
          <tr class="table-loading-row">
            <td :colspan="columns.length" class="state table-loading-cell">
              <div class="table-loading-stage">
                <LoadingState class="table-loading-status" :title="loadingText" :height="8" />
                <div class="table-loading-skeleton" aria-hidden="true">
                  <div v-for="slot in skeletonRowCount" :key="slot" class="table-skeleton-row">
                    <span
                      v-for="(col, index) in columns"
                      :key="col.key"
                      class="table-skeleton-col"
                      :class="[
                        { 'is-primary': col.primary, 'is-num': col.align === 'right' },
                        col.hide ? 'hide-' + col.hide : undefined,
                      ]"
                      :style="col.width ? { flexBasis: col.width } : undefined"
                    >
                      <span
                        class="table-skeleton-bar"
                        :style="{ width: skeletonWidth(col, index) }"
                      ></span>
                    </span>
                  </div>
                </div>
              </div>
            </td>
          </tr>
        </template>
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
import { computed } from "vue"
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
    /** 首次加载时按一页的典型行数占位，含顶部状态行；数据行数不同仍以真实数据为准 */
    loadingRows?: number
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
    loadingRows: 8,
  },
)

defineEmits<{ retry: [] }>()

const skeletonRowCount = computed(() => Math.max(0, Math.floor(props.loadingRows) - 1))
const SKELETON_WIDTHS = ["48%", "68%", "52%", "42%", "58%"] as const
const skeletonWidth = (col: TableColumn, index: number): string => {
  if (col.primary) return "64%"
  if (col.align === "right") return "52%"
  return SKELETON_WIDTHS[index % SKELETON_WIDTHS.length] ?? "48%"
}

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
/* 首次加载占位：状态行加同高骨架行，按最终行高占位；LoadingState 保留完整的延迟揭示与动画。 */
.table-loading-row:hover {
  background: transparent;
}
.table-loading-cell {
  padding: 0;
}
.table-loading-stage {
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
}
.table-loading-status {
  display: flex;
  align-items: center;
  gap: var(--sp-3);
  height: var(--row-h);
  padding: 0 16px;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
}
.table-loading-status :deep(.card-h) {
  flex: none;
  flex-wrap: nowrap;
  min-height: 0;
  padding: 0;
  gap: var(--sp-2);
}
.table-loading-status :deep(.card-t) {
  flex: none;
  color: var(--ink-3);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  font-weight: var(--fw-body);
}
.table-loading-status :deep(.card-h .r) {
  flex: none;
  margin-left: 0;
}
/* 状态行已写「加载中」，转圈旁不再重复一次。 */
.table-loading-status :deep(.card-h .r span:last-child) {
  display: none;
}
.table-loading-status :deep(.card-b) {
  flex: 1;
  min-width: 0;
  padding: 0;
}
.table-loading-status :deep(.load-b) {
  border-radius: var(--r-pill);
}
.table-loading-skeleton {
  display: flex;
  flex-direction: column;
  opacity: 0;
}
/* 骨架的揭示沿用紧随其后的 LoadingState 同一状态，重试/空态刷新也保持 300ms 延迟。 */
.table-loading-status.is-revealed + .table-loading-skeleton {
  opacity: 1;
}
.table-skeleton-row {
  display: flex;
  align-items: center;
  gap: var(--sp-4);
  height: var(--row-h);
  padding: 0 16px;
  border-bottom: 1px solid var(--line-soft);
}
.table-skeleton-row:last-child {
  border-bottom: 0;
}
.table-skeleton-col {
  display: flex;
  align-items: center;
  flex: 1 1 0;
  min-width: 0;
}
.table-skeleton-col.is-primary {
  flex: 1 1 auto;
}
.table-skeleton-col.is-num {
  justify-content: flex-end;
}
.table-skeleton-bar {
  display: block;
  height: 10px;
  border-radius: var(--r-pill);
  background: var(--card-2);
}
@media (max-width: 640px) {
  .table th,
  .table td {
    padding: 0 12px;
  }
  .table-loading-status {
    gap: var(--sp-2);
    padding: 0 12px;
  }
  .table-skeleton-row {
    gap: var(--sp-3);
    padding: 0 12px;
  }
}
</style>
