<template>
  <div class="auth-detail" data-testid="plugin-auth-detail">
    <div class="auth-head">
      <span v-if="showPlatform" class="auth-platform" data-testid="auth-detail-platform">
        {{ pluginPlatformLabel(authorization.platform) }}
      </span>
      <span
        class="st"
        :class="authStatusTone(statusKey)"
        data-testid="auth-detail-status"
        :data-status="statusKey"
      >
        {{ authStatusText(statusKey) }}
      </span>
      <span v-if="authorization.client_version" class="muted" data-testid="auth-detail-client">
        插件 {{ authorization.client_version }}
      </span>
    </div>

    <dl class="auth-fields">
      <div class="auth-field">
        <dt>授权范围</dt>
        <dd>{{ authorization.scope || "—" }}</dd>
      </div>
      <div class="auth-field">
        <dt>创建时间</dt>
        <dd>
          {{ authorization.created_at ? formatMonthDayTime(authorization.created_at) : "—" }}
        </dd>
      </div>
      <div class="auth-field">
        <dt>有效期</dt>
        <dd>{{ authorization.expires_at ? formatMonthDayTime(authorization.expires_at) : "—" }}</dd>
      </div>
      <div v-if="authorization.last_used_at" class="auth-field">
        <dt>上次使用</dt>
        <dd>{{ formatMonthDayTime(authorization.last_used_at) }}</dd>
      </div>
      <div v-if="authorization.revoked_at" class="auth-field">
        <dt>撤销时间</dt>
        <dd>{{ formatMonthDayTime(authorization.revoked_at) }}</dd>
      </div>
    </dl>

    <div v-if="statusKey !== 'REVOKED'" class="auth-actions">
      <AppButton
        size="sm"
        variant="ghost"
        class="text-danger"
        data-testid="revoke-auth"
        @click="$emit('revoke', authorization.id)"
      >
        撤销
      </AppButton>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * 插件授权详情（/me/oj 授权弹层与 /plugin/authorize 共用）。
 * 状态只读服务端 effective_status；凭据从不进入本组件（列表响应不含）。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { pluginPlatformLabel } from "@/shared/oj/catalog"
import { authStatusText, authStatusTone, authorizationStatusKey } from "../statusText"
import type { PluginAuthorization } from "../api"

const props = withDefaults(
  defineProps<{
    authorization: PluginAuthorization
    showPlatform?: boolean
  }>(),
  { showPlatform: true },
)

defineEmits<{ revoke: [authorizationId: string] }>()

const statusKey = computed(() => authorizationStatusKey(props.authorization))
</script>

<style scoped>
.auth-detail {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 0;
}
.auth-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  min-width: 0;
}
.auth-platform {
  font-size: var(--fs-sm);
  font-weight: var(--fw-medium);
  color: var(--ink);
  overflow-wrap: anywhere;
}
.auth-fields {
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 8px 16px;
}
.auth-field {
  display: flex;
  gap: 8px;
  min-width: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.auth-field dt {
  color: var(--ink-3);
  flex: none;
  min-width: 56px;
}
.auth-field dd {
  margin: 0;
  color: var(--ink);
  min-width: 0;
  overflow-wrap: anywhere;
}
.auth-actions {
  display: flex;
  justify-content: flex-end;
}
</style>
