<template>
  <AppModal
    :open="open"
    :title="'同步状态：' + (row?.label ?? '')"
    :subtitle="row?.channelLabel ?? ''"
    @close="$emit('close')"
  >
    <div v-if="row" class="body" data-testid="sync-detail-dialog">
      <div class="head">
        <span
          class="st"
          :class="syncStatusTone(row.raw.sync.status)"
          data-testid="sync-detail-status"
        >
          {{ syncStatusText(row.raw.sync.status) }}
        </span>
        <span class="muted">{{ row.channelLabel }}</span>
        <span v-if="row.bound" class="muted">已绑定</span>
      </div>

      <p v-if="row.syncHint" class="hint" data-testid="sync-detail-hint">{{ row.syncHint }}</p>

      <dl class="rows">
        <div class="item">
          <dt>上次成功</dt>
          <dd data-testid="sync-detail-last-success">{{ lastSuccess }}</dd>
        </div>
        <div class="item">
          <dt>上次尝试</dt>
          <dd data-testid="sync-detail-last-attempt">{{ lastAttempt }}</dd>
        </div>
        <div class="item">
          <dt>上次结束</dt>
          <dd>{{ lastFinished }}</dd>
        </div>
      </dl>

      <div v-if="row.failureText" class="failure" data-testid="sync-error">
        <div>失败原因：{{ row.failureText }}</div>
        <div v-if="row.failureCode" class="code" data-testid="sync-detail-code">
          错误码 {{ row.failureCode }}
        </div>
      </div>
      <p v-if="row.pendingFullSync" class="note">当前等待全量同步，完成后会更新该平台的数据。</p>
      <p v-if="row.needsRebindHint" class="warn">{{ row.needsRebindHint }}</p>
    </div>

    <template #footer>
      <AppButton
        size="sm"
        :disabled="refreshing"
        data-testid="sync-detail-refresh"
        @click="$emit('refresh')"
      >
        {{ refreshing ? "刷新中…" : "立即刷新" }}
      </AppButton>
      <AppButton size="sm" variant="primary" @click="$emit('close')">关闭</AppButton>
    </template>
  </AppModal>
</template>

<script setup lang="ts">
/**
 * 同步详情弹层：直接展示总览行里的统一摘要（服务端抓取与插件最近运行同一模型），
 * 不再按账号单独请求 sync-state；刷新由页面调用 overview.refresh(true)。
 * 中断/撤销用中性说明，只有真失败才显示红色失败原因与错误码。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { syncStatusText, syncStatusTone } from "../statusText"
import type { OjSyncRowView } from "../syncOverviewView"

const props = withDefaults(
  defineProps<{
    open: boolean
    row: OjSyncRowView | null
    refreshing?: boolean
  }>(),
  { refreshing: false },
)

defineEmits<{ close: []; refresh: [] }>()

const lastSuccess = computed(() => {
  const value = props.row?.raw.sync.last_success_at
  return value ? formatMonthDayTime(value) : "—"
})
const lastAttempt = computed(() => {
  const value = props.row?.raw.sync.last_attempt_at
  return value ? formatMonthDayTime(value) : "—"
})
const lastFinished = computed(() => {
  const value = props.row?.raw.sync.last_finished_at
  return value ? formatMonthDayTime(value) : "—"
})
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}
.hint {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.rows {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
  gap: 8px 16px;
}
.item {
  display: flex;
  gap: 8px;
  min-width: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.item dt {
  flex: none;
  min-width: 60px;
  color: var(--ink-3);
}
.item dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
  overflow-wrap: anywhere;
}
.failure {
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--bad);
  overflow-wrap: anywhere;
}
.code {
  margin-top: 4px;
  color: var(--ink-3);
  font-family: var(--mono);
}
.note {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
}
.warn {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--warn);
}
</style>
