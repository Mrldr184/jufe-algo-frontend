<template>
  <AppModal
    :open="open"
    :title="'同步状态：' + (meta?.label ?? '')"
    :subtitle="state?.account_id ? '绑定 ' + state.account_id : ''"
    @close="$emit('close')"
  >
    <div class="body">
      <ErrorState
        v-if="errorText"
        title="同步状态读取失败"
        :message="errorText"
        @retry="emit('refresh')"
      />

      <LoadingState
        v-else-if="loading && !state"
        title="正在读取同步状态"
        subtitle=""
        :height="72"
      />

      <template v-else-if="state">
        <div class="head">
          <span class="st" :class="tone">{{ statusText }}</span>
          <span class="mode">{{ syncModeText(state.mode) }}</span>
        </div>

        <dl class="rows">
          <div class="row">
            <dt>上次成功</dt>
            <dd>{{ formatMonthDayTime(state.last_success_at) }}</dd>
          </div>
          <div v-if="failureText" class="row" data-testid="sync-error">
            <dt>失败原因</dt>
            <dd class="bad">{{ failureText }}</dd>
          </div>
        </dl>
      </template>
    </div>
    <template #footer>
      <AppButton size="sm" :disabled="loading" @click="emit('refresh')">立即刷新</AppButton>
      <AppButton size="sm" variant="primary" @click="$emit('close')">关闭</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 同步状态面板（W3e-02）：数据来自 OJI 的 sync-state，不是 OJD 统计。
 * 只呈现当前状态、上次成功时间与失败原因（人话）；轮询节奏与暂停策略留在 useSyncState，
 * 不在界面上解释实现细节。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { syncFailureText } from "../failureText"
import { syncModeText, syncStatusText, syncStatusTone } from "../statusText"
import type { OjPlatformPresentation } from "@/shared/oj/catalog"
import type { SyncState } from "../api"

const props = defineProps<{
  open: boolean
  meta: OjPlatformPresentation | null
  state: SyncState | null
  loading: boolean
  errorText: string
}>()

const emit = defineEmits<{ close: []; refresh: [] }>()

const statusText = computed(() => syncStatusText(props.state?.status))
const tone = computed(() => syncStatusTone(props.state?.status))
const failureText = computed(() => {
  const text = syncFailureText(props.state?.last_error)
  if (text) return text
  return props.state?.status === "FAILED" ? "同步失败，请稍后重试。" : ""
})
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
.mode {
  font-size: 12px;
  color: var(--ink-2);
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
}
.row dt {
  color: var(--ink-3);
  min-width: 68px;
}
.row dd {
  margin: 0;
  color: var(--ink);
}
.bad {
  margin: 0;
  color: var(--bad);
  font-size: 12px;
}
</style>
