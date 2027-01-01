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
    <template #cell-user="{ row }">
      <LongText :text="syncJobUserText(asJob(row))" :title="syncJobUserText(asJob(row))" />
    </template>
    <template #cell-platform="{ row }">
      {{ row.platform ? platformLabelOf(String(row.platform)) : "全部平台" }}
    </template>
    <template #cell-status="{ row }">
      <span
        class="st"
        :class="syncJobStatusTone(String(row.status ?? ''))"
        data-testid="job-status"
        :data-status="String(row.status ?? '')"
      >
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
      <div v-if="failureOf(row).text || failureOf(row).code" class="failure">
        <LongText
          block
          :text="failureOf(row).text || '同步失败'"
          :title="failureOf(row).text || failureOf(row).code"
        />
        <span
          v-if="failureOf(row).code"
          class="mono failure-code"
          data-testid="job-error-code"
          :title="'错误码 ' + failureOf(row).code"
          >{{ failureOf(row).code }}</span
        >
      </div>
      <template v-else>—</template>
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
/** 同步作业表格：kind/状态/耗时/失败原因；重试只对终态作业出现 */
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import { syncFailureReason, type SyncFailureReason } from "../failureText"
import {
  isTerminalStatus,
  syncJobDurationText,
  syncJobKindText,
  syncJobStatusText,
  syncJobStatusTone,
  syncJobUserText,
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
  { key: "user", title: "用户", hide: "640" },
  { key: "platform", title: "平台", hide: "640" },
  { key: "status", title: "状态", width: "88px" },
  { key: "created", title: "创建时间", width: "132px", hide: "640" },
  { key: "duration", title: "耗时", align: "right", width: "88px", hide: "640" },
  { key: "error", title: "失败原因", hide: "640" },
  { key: "actions", title: "操作", align: "right", width: "152px" },
]

const asJob = (row: Record<string, unknown>): SyncJob => row as unknown as SyncJob

const failureOf = (row: Record<string, unknown>): SyncFailureReason =>
  syncFailureReason(String(row.error_code ?? ""), String(row.error_message ?? ""))
</script>

<style scoped>
.failure {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.failure-code {
  font-size: var(--fs-2xs);
  line-height: var(--lh-2xs, 1.4);
  color: var(--ink-3);
  white-space: nowrap;
}
.acts {
  display: flex;
  flex-wrap: nowrap;
  justify-content: flex-end;
  gap: 4px;
}
@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
