<template>
  <article
    class="oj-row list-divider"
    data-testid="oj-row"
    :data-platform="row.platform"
    :data-channel="row.channel"
    :data-bound="row.bound ? 'true' : 'false'"
  >
    <div class="oj-main">
      <div class="oj-title">
        <i
          class="pdot"
          :data-platform="row.platform"
          :style="{ background: row.colorVar }"
          aria-hidden="true"
        ></i>
        <span class="oj-name">{{ row.label }}</span>
        <span class="st none" data-testid="oj-channel">{{ row.channelLabel }}</span>
        <span
          class="st"
          :class="row.stateTone"
          data-testid="oj-binding-state"
          :data-state="String(row.raw.binding_state ?? '')"
        >
          {{ row.stateText }}
        </span>
      </div>

      <div v-if="row.accountLabel" class="oj-line" data-testid="oj-account">
        <span class="oj-account-name">{{ row.accountLabel }}</span>
        <span v-if="row.accountNote" class="muted"> · {{ row.accountNote }}</span>
      </div>

      <div v-if="row.authorizationLine" class="oj-line" data-testid="oj-authorization">
        <span class="muted">插件授权：</span>{{ row.authorizationLine }}
      </div>

      <div class="oj-line" data-testid="oj-sync-summary" :data-sync-status="row.raw.sync.status">
        {{ row.syncLine }}
        <span v-if="row.pendingFullSync" class="muted"> · 等待全量同步</span>
      </div>

      <p v-if="row.failureText" class="oj-failure" data-testid="oj-failure">
        {{ row.failureText }}
      </p>
      <p v-if="row.needsRebindHint" class="oj-warn" data-testid="oj-rebind-hint">
        {{ row.needsRebindHint }}
      </p>
      <p class="oj-note meta-text">{{ row.description }}</p>
    </div>

    <div class="oj-acts">
      <AppButton
        v-for="action in row.actions"
        :key="action.id"
        size="md"
        :variant="action.variant"
        :class="{ 'text-danger': action.danger }"
        :data-testid="action.testId"
        :data-action="action.id"
        @click="$emit('action', action.id)"
      >
        {{ action.label }}
      </AppButton>
    </div>
  </article>
</template>

<script setup lang="ts">
/**
 * 六平台统一的同步行（同一骨架与动作模型）。
 * 所有差异（渠道、是否绑定、可执行动作）都来自后端 overview 的字段与 actions；
 * 这里不按平台或渠道分支，也不补按钮。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import type { OjSyncAction } from "../api"
import type { OjSyncRowView } from "../syncOverviewView"

defineProps<{ row: OjSyncRowView }>()
defineEmits<{ action: [action: OjSyncAction] }>()
</script>

<style scoped>
.oj-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
  min-width: 0;
}
.oj-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.oj-title {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.oj-name {
  font-size: var(--fs-base);
  line-height: 22px;
  font-weight: var(--fw-medium);
  color: var(--ink);
  overflow-wrap: anywhere;
}
.oj-line {
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  overflow-wrap: anywhere;
}
.oj-account-name {
  font-family: var(--mono);
  color: var(--ink);
}
.oj-failure {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--bad);
  overflow-wrap: anywhere;
}
.oj-warn {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--warn);
  overflow-wrap: anywhere;
}
.oj-note {
  margin: 0;
  color: var(--ink-3);
}
.oj-acts {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  flex-shrink: 0;
  max-width: 55%;
}
@media (max-width: 640px) {
  .oj-row {
    flex-direction: column;
    gap: 10px;
  }
  .oj-acts {
    width: 100%;
    max-width: none;
    justify-content: flex-start;
  }
}
</style>
