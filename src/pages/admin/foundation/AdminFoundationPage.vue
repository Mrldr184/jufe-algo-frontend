<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <div class="card">
      <div class="card-h">
        <div class="card-t">赞助记录</div>
        <div class="card-s">录入 / 审核 / 撤销待接入后端契约</div>
      </div>
      <div class="card-b">
        <div v-if="sponsors.length" class="tbl-wrap">
          <table class="tbl">
            <thead>
              <tr class="th">
                <th>日期</th>
                <th>赞助者</th>
                <th>档位</th>
                <th class="num">金额</th>
                <th>匿名</th>
                <th>状态</th>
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
        <div v-if="expenses.length" class="tbl-wrap">
          <table class="tbl">
            <thead>
              <tr class="th">
                <th>日期</th>
                <th>分类</th>
                <th class="num">金额</th>
                <th>用途</th>
                <th>经办</th>
                <th>凭证</th>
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
