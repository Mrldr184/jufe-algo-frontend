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
    </div>

    <p v-if="statusKey === 'EXPIRED'" class="auth-permanent" data-testid="auth-detail-expired-note">
      授权已失效，请重新连接授权。
    </p>
    <p
      v-else-if="statusKey === 'REVOKED'"
      class="auth-permanent"
      data-testid="auth-detail-revoked-note"
    >
      授权已撤销；已同步的数据仍保留，撤销不会删除数据。
    </p>
    <p v-else class="auth-permanent" data-testid="auth-detail-permanent">
      {{ permanentNote }}
    </p>

    <dl class="auth-fields">
      <div class="auth-field">
        <dt>授权范围</dt>
        <dd data-testid="auth-detail-scope">{{ scopeText }}</dd>
      </div>
      <div class="auth-field">
        <dt>创建时间</dt>
        <dd data-testid="auth-detail-created">
          {{ authorization.created_at ? formatMonthDayTime(authorization.created_at) : "—" }}
        </dd>
      </div>
      <div class="auth-field">
        <dt>上次使用</dt>
        <dd data-testid="auth-detail-last-used">{{ lastUsedText }}</dd>
      </div>
      <div class="auth-field">
        <dt>插件版本</dt>
        <dd data-testid="auth-detail-client">{{ authorization.client_version || "—" }}</dd>
      </div>
      <div v-if="authorization.revoked_at" class="auth-field">
        <dt>撤销时间</dt>
        <dd data-testid="auth-detail-revoked-at">
          {{ formatMonthDayTime(authorization.revoked_at) }}
        </dd>
      </div>
    </dl>

    <div v-if="canRevoke" class="auth-actions">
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
 * 状态只读服务端 effective_status；设备授权永久有效，不展示或判断历史 expires_at。
 * 凭据从不进入本组件（列表响应不含）。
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

const scopeText = computed(() => {
  const raw = typeof props.authorization.scope === "string" ? props.authorization.scope.trim() : ""
  if (!raw) return "—"
  return raw
    .split(/\s+/)
    .map((part) => (part === "oj.sync" || part === "oj:sync" ? `同步提交记录（${part}）` : part))
    .join("、")
})

const lastUsedText = computed(() =>
  props.authorization.last_used_at ? formatMonthDayTime(props.authorization.last_used_at) : "—",
)

const permanentNote = computed(() =>
  statusKey.value === "PENDING"
    ? "领取码 2 分钟内有效；授权生效后一直有效，直到你撤销或解绑。"
    : "授权一直有效，直到你撤销或解绑",
)

// EXPIRED 是历史兼容/失效状态：展示层不再提供撤销入口，避免与「重新连接授权」冲突。
const canRevoke = computed(() => statusKey.value !== "REVOKED" && statusKey.value !== "EXPIRED")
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
.auth-permanent {
  margin: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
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
