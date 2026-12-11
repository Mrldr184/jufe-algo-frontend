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
            {{ formatAmount(summary.balance) }}
          </span>
        </div>
      </div>

      <div v-if="entries.length" class="tbl-wrap">
        <table class="tbl">
          <thead>
            <tr class="th">
              <th>日期</th>
              <th>分类</th>
              <th class="num">金额</th>
              <th>用途</th>
              <th>经办</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in entries" :key="entry.id">
              <td>{{ entry.occurredAt }}</td>
              <td>{{ EXPENSE_CATEGORY_LABEL[entry.category] }}</td>
              <td class="num">{{ formatAmount(entry.amount) }}</td>
              <td class="desc">{{ entry.description }}</td>
              <td>{{ entry.operator }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <EmptyState
        v-else
        title="暂无支出记录"
        description="经费公示开通后会展示每一笔支出"
        icon="inbox"
        compact
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import type { ExpenseEntry } from "../types"
import type { LedgerSummary } from "../tier"
import { formatAmount } from "../tier"
import { EXPENSE_CATEGORY_LABEL } from "../data"

defineProps<{
  entries: ExpenseEntry[]
  summary: LedgerSummary
}>()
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
  color: var(--ink-3);
  font-size: 12px;
}
.s-v {
  font-family: var(--mono);
  font-size: 18px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
}
.s-v.negative {
  color: var(--bad);
}
.tbl-wrap {
  overflow-x: auto;
}
.desc {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
