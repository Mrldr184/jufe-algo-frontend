<template>
  <section class="card">
    <div class="card-h">
      <div class="card-t">已授权插件</div>
      <div class="card-s">插件同步需要授权；撤销后插件立即失效。</div>
    </div>
    <div class="card-b">
      <ErrorState
        v-if="errorText"
        title="授权列表加载失败"
        :message="errorText"
        @retry="$emit('reload')"
      />

      <AppTable
        v-else
        :columns="columns"
        :rows="rows"
        :loading="loading"
        :row-key="(row) => String(row.id ?? '')"
        empty-title="还没有插件授权"
        empty-description="到洛谷 / QOJ 页面点「连接 JUFE Algo」完成授权后，这里会显示已授权的插件"
      >
        <template #cell-platform="{ row }">{{
          pluginPlatformLabel(String(row.platform ?? ""))
        }}</template>
        <template #cell-status="{ row }">
          <span class="st" :class="authStatusTone(String(row.status ?? ''))">
            {{ authStatusText(String(row.status ?? "")) }}
          </span>
        </template>
        <template #cell-scope="{ row }">
          <LongText :text="String(row.scope ?? '') || '—'" />
        </template>
        <template #cell-expires="{ row }">
          {{ row.expires_at ? formatMonthDayTime(row.expires_at) : "长期有效" }}
        </template>
        <template #cell-actions="{ row }">
          <AppButton
            v-if="row.status !== 'REVOKED'"
            size="sm"
            variant="danger"
            data-testid="revoke-auth"
            @click="$emit('revoke', asAuth(row))"
            >撤销</AppButton
          >
          <span v-else class="muted">已撤销</span>
        </template>
      </AppTable>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 插件授权列表（W3e-02）：只展示元信息，凭据永不出现在列表响应里（契约明示） */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { authStatusText, authStatusTone, pluginPlatformLabel } from "../constants"
import type { PluginAuthorization } from "../api"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ reload: []; revoke: [auth: PluginAuthorization] }>()

const columns: TableColumn[] = [
  { key: "platform", title: "平台" },
  { key: "status", title: "状态" },
  { key: "scope", title: "范围" },
  { key: "expires", title: "有效期" },
  { key: "actions", title: "操作", align: "right" },
]

const asAuth = (row: Record<string, unknown>): PluginAuthorization =>
  row as unknown as PluginAuthorization
</script>

<style scoped>
.card {
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card);
}
.card-h {
  padding: 14px 16px;
  border-bottom: 1px solid var(--line);
}
.card-t {
  font-size: 14px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.card-s {
  font-size: 12px;
  color: var(--ink-3);
}
.card-b {
  padding: 16px;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
