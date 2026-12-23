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
        :row-key="(row) => rowText(row, 'id')"
        empty-title="还没有插件授权"
        :empty-description="emptyDescription"
      >
        <template #cell-platform="{ row }">{{
          pluginPlatformLabel(rowText(row, "platform"))
        }}</template>
        <template #cell-status="{ row }">
          <span class="st" :class="authStatusTone(rowStatus(row))">
            {{ authStatusText(rowStatus(row)) }}
          </span>
        </template>
        <template #cell-scope="{ row }">
          <LongText :text="rowText(row, 'scope') || '—'" />
        </template>
        <template #cell-expires="{ row }">
          {{
            rowText(row, "expires_at") ? formatMonthDayTime(rowText(row, "expires_at")) : "长期有效"
          }}
        </template>
        <template #cell-actions="{ row }">
          <AppButton
            v-if="rowStatus(row) !== 'REVOKED'"
            size="sm"
            variant="ghost"
            class="text-danger"
            data-testid="revoke-auth"
            @click="$emit('revoke', rowText(row, 'id'))"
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
import { PLUGIN_PLATFORM_LIST_TEXT, pluginPlatformLabel } from "@/shared/oj/catalog"
import { authStatusText, authStatusTone, authorizationStatusKey } from "../statusText"
import type { PluginAuthorization } from "../api"

withDefaults(
  defineProps<{
    rows: PluginAuthorization[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ reload: []; revoke: [authId: string] }>()

const emptyDescription =
  "到" + PLUGIN_PLATFORM_LIST_TEXT + " 页面点「连接 JUFE Algo」完成授权后，这里会显示已授权的插件"

const columns: TableColumn[] = [
  { key: "platform", title: "平台", primary: true },
  { key: "status", title: "状态", width: "80px" },
  { key: "scope", title: "范围", hide: "640" },
  { key: "expires", title: "有效期", width: "132px", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "120px" },
]

const rowText = (row: Record<string, unknown>, key: string): string => {
  const value = row[key]
  return typeof value === "string" ? value : ""
}

const rowStatus = (row: Record<string, unknown>): string =>
  authorizationStatusKey({
    effective_status: rowText(row, "effective_status"),
    status: rowText(row, "status"),
  })
</script>
