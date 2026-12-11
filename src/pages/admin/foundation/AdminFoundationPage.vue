<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <div class="card">
      <div class="card-h">
        <div class="card-t">赞助记录</div>
        <div class="card-s">录入 / 审核 / 撤销待接入后端契约</div>
      </div>
      <div class="card-b">
        <div v-if="sponsors.length" class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">日期</th>
                <th scope="col">赞助者</th>
                <th scope="col">档位</th>
                <th scope="col" class="num">金额</th>
                <th scope="col">匿名</th>
                <th scope="col">状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in sponsors" :key="item.id">
                <td>{{ item.createdAt }}</td>
                <td>{{ displayName(item) }}</td>
                <td>{{ tierName(item.tierKey) }}</td>
                <td class="num">{{ formatAmount(item.amount) }}</td>
                <td>{{ item.anonymous ? "是" : "否" }}</td>
                <td>{{ SPONSOR_STATUS_LABEL[item.status] }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState v-else title="暂无赞助记录" icon="inbox" compact />
      </div>
    </div>

    <div class="card">
      <div class="card-h">
        <div class="card-t">支出台账</div>
        <div class="card-s">合计 {{ formatAmount(summary.expense) }}</div>
      </div>
      <div class="card-b">
        <div v-if="expenses.length" class="table-wrap">
          <table class="table">
            <thead>
              <tr>
                <th scope="col">日期</th>
                <th scope="col">分类</th>
                <th scope="col" class="num">金额</th>
                <th scope="col">用途</th>
                <th scope="col">经办</th>
                <th scope="col">凭证</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in expenses" :key="item.id">
                <td>{{ item.occurredAt }}</td>
                <td>{{ EXPENSE_CATEGORY_LABEL[item.category] }}</td>
                <td class="num">{{ formatAmount(item.amount) }}</td>
                <td class="desc">{{ item.description }}</td>
                <td>{{ item.operator }}</td>
                <td>{{ item.receiptUrl ? "已上传" : "待补" }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <EmptyState v-else title="暂无支出记录" icon="inbox" compact />
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 后台「枫零基金」（/dashboard/foundation，仅管理员）。
 *
 * 本期为只读台账，数据与公开页同源；录入/审核需后端契约，留待后续。
 */
import {
  DEMO_EXPENSES,
  DEMO_SPONSORS,
  EXPENSE_CATEGORY_LABEL,
  SPONSOR_STATUS_LABEL,
  TIERS,
  displayName,
  formatAmount,
  summarizeLedger,
} from "@/features/foundation"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "枫零基金" }]
const sponsors = DEMO_SPONSORS
const expenses = DEMO_EXPENSES
const summary = summarizeLedger(DEMO_SPONSORS, DEMO_EXPENSES)

const tierName = (key: string): string => TIERS.find((tier) => tier.key === key)?.name ?? key
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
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
.desc {
  max-width: 320px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
