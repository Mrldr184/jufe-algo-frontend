<template>
  <div class="card">
    <div class="card-h">
      <div class="card-t">经费公示</div>
      <div class="card-s">每笔收支可查，接受监督</div>
    </div>
    <div class="card-b">
      <div class="summary">
        <div class="sum-item">
          <span class="s-l">收入</span>
          <span class="s-v">{{ formatAmount(summary.income) }}</span>
        </div>
        <div class="sum-item">
          <span class="s-l">支出</span>
          <span class="s-v">{{ formatAmount(summary.expense) }}</span>
        </div>
        <div class="sum-item">
          <span class="s-l">余额</span>
          <span class="s-v" :class="{ negative: summary.balance < 0 }">
            {{ formatSignedAmount(summary.balance) }}
          </span>
        </div>
      </div>

      <AppTable
        :columns="columns"
        :rows="rows"
        :row-key="rowKey"
        empty-title="暂无支出记录"
        empty-description="经费公示开通后会展示每一笔支出"
      >
        <template #cell-occurredAt="{ row }">{{ formatDate(row.occurredAt) }}</template>
        <template #cell-category="{ row }">
          {{ EXPENSE_CATEGORY_LABEL[asExpense(row).category] }}
        </template>
        <template #cell-amount="{ row }">{{ formatAmount(Number(row.amount)) }}</template>
        <template #cell-description="{ row }">
          <LongText :text="String(row.description ?? '')" block />
        </template>
        <template #cell-operator="{ row }">{{ row.operator }}</template>
      </AppTable>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 经费公示表（/support）：汇总条 + AppTable 台账。
 *
 * 行高 / 数值列右对齐 / 五态 / 卡内横向滚动都由 AppTable 承担；
 * 日期按 Asia/Shanghai 格式化（YYYY-MM-DD，跨年不丢年份），不直出 ISO。
 * 余额可为负：formatAmount 只表达金额绝对值，余额走 formatSignedAmount 保留「-」；
 * 超支是提示不是错误，用 --warn，--bad 留给真正的错误态。
 */
import { computed } from "vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatDate } from "@/shared/utils/datetime"
import { EXPENSE_CATEGORY_LABEL } from "../constants"
import { formatAmount, formatSignedAmount, type LedgerSummary } from "../tier"
import type { ExpenseEntry } from "../types"

const props = defineProps<{
  entries: ExpenseEntry[]
  summary: LedgerSummary
}>()

const columns: TableColumn[] = [
  { key: "occurredAt", title: "日期", width: "120px" },
  { key: "category", title: "分类", width: "96px" },
  { key: "amount", title: "金额", align: "right", width: "104px" },
  { key: "description", title: "用途", primary: true },
  { key: "operator", title: "经办", hide: "640" },
]

const rows = computed(() => props.entries as unknown as Record<string, unknown>[])
const asExpense = (row: Record<string, unknown>): ExpenseEntry => row as unknown as ExpenseEntry
const rowKey = (row: Record<string, unknown>): string => String(row.id ?? "")
</script>

<style scoped>
.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 24px;
  margin-bottom: 16px;
}
.sum-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.s-l {
  color: var(--ink-2);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.s-v {
  font-size: var(--fs-3xl);
  line-height: var(--lh-3xl);
  font-weight: var(--fw-bold);
  color: var(--ink);
  font-variant-numeric: tabular-nums;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
.s-v.negative {
  color: var(--warn);
}
</style>
