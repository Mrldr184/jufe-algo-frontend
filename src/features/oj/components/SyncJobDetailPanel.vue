<template>
  <AppModal
    :open="open"
    title="同步作业"
    :subtitle="job ? syncJobKindText(job.kind) : ''"
    @close="$emit('close')"
  >
    <div class="body">
      <ErrorState
        v-if="pollError"
        title="同步作业读取失败"
        :message="pollError"
        @retry="$emit('refresh')"
      />

      <LoadingState v-if="!job" title="正在读取作业" subtitle="" :height="80" />

      <template v-else>
        <div class="head">
          <span
            class="st"
            :class="syncJobStatusTone(job.status)"
            data-testid="job-detail-status"
            :data-status="job.status"
            >{{ syncJobStatusText(job.status) }}</span
          >
          <span class="muted">{{ job.platform ? platformLabelOf(job.platform) : "全部平台" }}</span>
        </div>

        <dl class="rows">
          <div class="row row--wide">
            <dt>作业 ID</dt>
            <dd class="mono break" data-testid="job-detail-id">{{ job.id }}</dd>
          </div>
          <div class="row row--wide">
            <dt>用户</dt>
            <dd data-testid="job-detail-user">{{ syncJobUserText(job) }}</dd>
          </div>
          <div class="row row--wide">
            <dt>用户 ID（技术标识）</dt>
            <dd class="mono break" data-testid="job-detail-user-id">
              {{ syncJobUserIdText(job) }}
            </dd>
          </div>
          <div class="row">
            <dt>类型</dt>
            <dd>{{ syncJobKindText(job.kind) }}</dd>
          </div>
          <div class="row">
            <dt>平台</dt>
            <dd>{{ job.platform ? platformLabelOf(job.platform) : "全部平台" }}</dd>
          </div>
          <div class="row">
            <dt>状态</dt>
            <dd>{{ syncJobStatusText(job.status) }}</dd>
          </div>
          <div class="row">
            <dt>创建</dt>
            <dd>{{ formatMonthDayTime(job.created_at) }}</dd>
          </div>
          <div class="row">
            <dt>开始</dt>
            <dd>{{ formatMonthDayTime(job.started_at) }}</dd>
          </div>
          <div class="row">
            <dt>结束</dt>
            <dd>{{ formatMonthDayTime(job.finished_at) }}</dd>
          </div>
          <div class="row">
            <dt>耗时</dt>
            <dd class="num">{{ syncJobDurationText(job) }}</dd>
          </div>
        </dl>

        <div v-if="failure.text || failure.code" class="failure" data-testid="job-error">
          <p class="bad">{{ failure.text || "同步失败，请稍后重试。" }}</p>
          <p v-if="failure.code" class="failure-code">
            错误码：<span class="mono" data-testid="job-error-code">{{ failure.code }}</span>
          </p>
        </div>
      </template>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="polling" @click="$emit('refresh')">立即刷新</AppButton>
      <AppButton size="sm" variant="primary" @click="$emit('close')">关闭</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 同步作业详情面板：耗时与失败原因统一口径，未完成显示「—」；
 * 只呈现作业状态与失败原因，不在界面上解释轮询/自动刷新。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { platformLabelOf } from "@/shared/utils/platform"
import { syncFailureReason } from "../failureText"
import {
  syncJobDurationText,
  syncJobKindText,
  syncJobStatusText,
  syncJobStatusTone,
  syncJobUserIdText,
  syncJobUserText,
} from "../useSyncJobs"
import type { SyncJob } from "../api"

const props = withDefaults(
  defineProps<{
    open: boolean
    job: SyncJob | null
    polling?: boolean
    pausedByHidden?: boolean
    pollError?: string
    pollIntervalSeconds?: number
  }>(),
  { polling: false, pausedByHidden: false, pollError: "", pollIntervalSeconds: 5 },
)

defineEmits<{ close: []; refresh: []; stop: [] }>()

const failure = computed(() => syncFailureReason(props.job?.error_code, props.job?.error_message))
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.rows {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 8px 16px;
}
.row {
  display: flex;
  gap: 8px;
  font-size: 13px;
  min-width: 0;
}
.row--wide {
  grid-column: 1 / -1;
}
.row dt {
  color: var(--ink-3);
  min-width: 52px;
  flex: none;
}
.row dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  overflow-wrap: anywhere;
}
.mono {
  font-family: var(--mono);
}
.break {
  overflow-wrap: anywhere;
}
.num {
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
.failure {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 13px;
}
.failure-code {
  margin: 0;
  color: var(--ink-2);
  font-size: 12px;
  overflow-wrap: anywhere;
}
</style>
