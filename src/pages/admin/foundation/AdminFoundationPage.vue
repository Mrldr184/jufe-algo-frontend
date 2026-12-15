<template>
  <section class="page">
    <NoPermission v-if="!allowed" description="仅管理员可查看枫零基金台账。" />

    <template v-else>
      <PageHeader :crumbs="crumbs">
        <AppButton size="sm" :disabled="loading" data-testid="foundation-refresh" @click="load">
          刷新
        </AppButton>
      </PageHeader>

      <div v-if="IS_DEMO" class="demo-note" data-testid="foundation-demo-note">
        以下为示例数据，不代表真实的赞助与经费记录。
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">赞助记录</div>
          <div class="card-s">录入 / 审核 / 撤销暂未开放</div>
        </div>
        <div class="card-b">
          <AppTable
            :columns="sponsorColumns"
            :rows="sponsorRows"
            :loading="loading"
            :error="errorText"
            :row-key="rowKey"
            empty-title="暂无赞助记录"
            empty-description="有赞助记录后会显示在这里"
            @retry="load"
          >
            <template #cell-createdAt="{ row }">{{ formatDate(row.createdAt) }}</template>
            <template #cell-name="{ row }">{{ displayName(asSponsor(row)) }}</template>
            <template #cell-tier="{ row }">{{ tierName(row.tierKey) }}</template>
            <template #cell-amount="{ row }">{{ formatAmount(Number(row.amount)) }}</template>
            <template #cell-anonymous="{ row }">{{ row.anonymous ? "是" : "否" }}</template>
            <template #cell-status="{ row }">{{ sponsorStatusText(row.status) }}</template>
          </AppTable>
        </div>
      </div>

      <div class="card">
        <div class="card-h">
          <div class="card-t">支出台账</div>
          <div class="card-s">合计 {{ formatAmount(summary.expense) }}</div>
        </div>
        <div class="card-b">
          <AppTable
            :columns="expenseColumns"
            :rows="expenseRows"
            :loading="loading"
            :error="errorText"
            :row-key="rowKey"
            empty-title="暂无支出记录"
            empty-description="有支出记录后会显示在这里"
            @retry="load"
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
            <template #cell-receipt="{ row }">
              <a
                v-if="row.receiptUrl"
                class="link"
                :href="String(row.receiptUrl)"
                target="_blank"
                rel="noopener noreferrer"
              >
                查看凭证
              </a>
              <span v-else class="muted">待补</span>
            </template>
          </AppTable>
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 后台「枫零基金」（/dashboard/foundation，仅管理员）。
 *
 * 本期为只读台账，数据与公示页同源（IS_DEMO 示例种子）；录入 / 审核需后端契约，留待后续。
 * 权限：父路由 meta.requiresRole=admin 已拦截，本页再兜底 NoPermission（入口隐藏 ≠ 权限），
 * 后端仍二次校验。五态（加载 / 错误 / 空 / 正常 / 无权限）由 AppTable 与本页承担；
 * 日期按 Asia/Shanghai 格式化为 YYYY-MM-DD（跨年不丢年份），凭证只在外链有效时渲染，
 * 空值显示「待补」。错误态现为「就位待后端」：示例种子不抛错，接后端后 4xx/5xx 才会走到。
 */
import { computed, onMounted } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import NoPermission from "@/shared/ui/states/NoPermission.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"
import { useAuthStore } from "@/shared/stores/auth"
import { formatDate } from "@/shared/utils/datetime"
import {
  EXPENSE_CATEGORY_LABEL,
  IS_DEMO,
  SPONSOR_STATUS_LABEL,
  TIERS,
  displayName,
  formatAmount,
  useFoundationLedger,
  type ExpenseEntry,
  type SponsorEntry,
  type SponsorStatus,
} from "@/features/foundation"

const crumbs = [{ label: "后台", to: "/dashboard" }, { label: "枫零基金" }]

const auth = useAuthStore()
const allowed = computed(() => auth.isAdmin)

const { sponsors, expenses, summary, loading, errorText, load } = useFoundationLedger()

const sponsorColumns: TableColumn[] = [
  { key: "createdAt", title: "日期", width: "120px", hide: "640" },
  { key: "name", title: "赞助者", primary: true },
  { key: "tier", title: "档位", width: "96px" },
  { key: "amount", title: "金额", align: "right", width: "96px" },
  { key: "anonymous", title: "匿名", hide: "640" },
  { key: "status", title: "状态", width: "88px" },
]

const expenseColumns: TableColumn[] = [
  { key: "occurredAt", title: "日期", width: "120px", hide: "640" },
  { key: "category", title: "分类", width: "96px" },
  { key: "amount", title: "金额", align: "right", width: "96px" },
  { key: "description", title: "用途", primary: true },
  { key: "operator", title: "经办", hide: "640" },
  { key: "receipt", title: "凭证", hide: "640" },
]

const sponsorRows = computed(() => sponsors.value as unknown as Record<string, unknown>[])
const expenseRows = computed(() => expenses.value as unknown as Record<string, unknown>[])

const asSponsor = (row: Record<string, unknown>): SponsorEntry => row as unknown as SponsorEntry
const asExpense = (row: Record<string, unknown>): ExpenseEntry => row as unknown as ExpenseEntry
const rowKey = (row: Record<string, unknown>): string => String(row.id ?? "")

const tierName = (key: unknown): string =>
  TIERS.find((tier) => tier.key === key)?.name ?? String(key ?? "—")

const sponsorStatusText = (status: unknown): string =>
  SPONSOR_STATUS_LABEL[status as SponsorStatus] ?? String(status ?? "—")

onMounted(() => {
  // 非管理员直接看 NoPermission；有权限才读台账（入口隐藏 ≠ 权限，后端仍二次校验）
  if (allowed.value) void load()
})
</script>

<style scoped></style>
