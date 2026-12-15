<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.id ?? '')"
    empty-title="还没有同步作业"
    empty-description="后台每小时定时同步；也可以手动触发一次"
    @retry="$emit('refresh')"
  >
    <template #cell-kind="{ row }">{{ syncJobKindText(String(row.kind ?? "")) }}</template>
    <template #cell-platform="{ row }">
      {{ row.platform ? platformLabelOf(String(row.platform)) : "全部平台" }}
    </template>
    <template #cell-status="{ row }">
      <span class="st" :class="syncJobStatusTone(String(row.status ?? ''))">
        {{ syncJobStatusText(String(row.status ?? "")) }}
      </span>
    </template>
    <template #cell-created="{ row }">
      <span class="muted">{{ formatMonthDayTime(row.created_at) }}</span>
    </template>
    <template #cell-duration="{ row }">
      <!-- 未结束的作业耗时是「—」，不是 0 -->
      <span class="num">{{ syncJobDurationText(asJob(row)) }}</span>
    </template>
    <template #cell-error="{ row }">
      <LongText
        :text="
          syncFailureText(String(row.error_message ?? '') || String(row.error_code ?? '')) || '—'
        "
      />
    </template>
    <template #cell-actions="{ row }">
      <div class="acts">
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="job-detail"
          @click="$emit('detail', asJob(row))"
        >
          详情
        </AppButton>
        <AppButton
          v-if="isTerminalStatus(String(row.status ?? ''))"
          size="sm"
          variant="ghost"
          data-testid="job-retry"
          @click="$emit('retry', asJob(row))"
        >
          重试
        </AppButton>
      </div>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/** 同步作业表格（W3e-06）：kind/状态/耗时/失败原因；重试只对终态作业出现 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import { syncFailureText } from "../constants"
import {
  isTerminalStatus,
  syncJobDurationText,
  syncJobKindText,
  syncJobStatusText,
  syncJobStatusTone,
} from "../useSyncJobs"
import type { SyncJob } from "../api"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ refresh: []; detail: [job: SyncJob]; retry: [job: SyncJob] }>()

const columns: TableColumn[] = [
  { key: "kind", title: "类型", primary: true },
  { key: "platform", title: "平台", hide: "640" },
  { key: "status", title: "状态", width: "88px" },
  { key: "created", title: "创建时间", width: "132px", hide: "640" },
  { key: "duration", title: "耗时", align: "right", width: "88px", hide: "640" },
  { key: "error", title: "失败原因", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "116px" },
]

const asJob = (row: Record<string, unknown>): SyncJob => row as unknown as SyncJob
</script>

<style scoped>
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.num {
  font-variant-numeric: tabular-nums;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
