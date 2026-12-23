<template>
  <div class="oj-list">
    <div
      v-for="row in rows"
      :key="row.meta.code"
      class="oj-row list-divider"
      data-testid="oj-row"
      :data-platform="row.meta.code"
    >
      <div class="oj-main">
        <div class="oj-title">
          <i
            class="pdot"
            :style="{ background: platformColorVarOf(row.meta.code) }"
            aria-hidden="true"
          ></i>
          <span class="oj-name cell-main">{{ row.meta.label }}</span>
          <span v-if="isPluginPlatform(row.meta.code)" class="st wait" data-testid="needs-plugin"
            >需插件</span
          >
          <span v-if="row.account" class="st" :class="syncStatusTone(row.account.status)">
            {{ syncStatusText(row.account.status) }}
          </span>
        </div>
        <div class="oj-sub meta-text">
          <template v-if="row.account">
            <span class="mono">{{ row.account.username }}</span>
            <span class="sep muted">·</span>
            <span>{{ syncModeText(row.account.mode) }}</span>
            <span class="sep muted">·</span>
            <span>{{ lastSyncText(row.account) }}</span>
          </template>
          <span
            v-else-if="row.authorizationActive"
            class="muted"
            data-testid="oj-authorization-active"
          >
            已绑定 · 插件同步
          </span>
          <span v-else class="muted">未绑定</span>
        </div>
        <p class="oj-note meta-text">{{ row.meta.description }}</p>
      </div>

      <div class="oj-acts">
        <template v-if="row.account">
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="oj-sync-state"
            @click="$emit('syncState', row.account)"
            >同步状态</AppButton
          >
          <AppButton
            size="sm"
            variant="ghost"
            data-testid="oj-rebind"
            @click="$emit('rebind', row.meta, row.account)"
            >换绑</AppButton
          >
          <AppButton
            size="sm"
            variant="ghost"
            class="text-danger"
            data-testid="oj-unbind"
            @click="$emit('unbind', row.account)"
            >解绑</AppButton
          >
        </template>
        <AppButton
          v-else-if="row.authorizationActive"
          size="sm"
          variant="ghost"
          data-testid="oj-manage-auth"
          @click="$emit('manageAuth', row.meta)"
          >管理授权</AppButton
        >
        <AppButton
          v-else
          size="sm"
          variant="primary"
          data-testid="oj-bind"
          @click="$emit('bind', row.meta)"
          >绑定</AppButton
        >
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * OJ 绑定列表（W3e-01）：6 平台固定成行，未绑定也展示（带说明）。
 * 洛谷/QOJ/AtCoder 标「需插件」；力扣说明仅中国站 + 仅生涯汇总。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import { platformColorVarOf } from "@/shared/utils/platform"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { isPluginPlatform, type OjPlatformPresentation } from "@/shared/oj/catalog"
import { syncModeText, syncStatusText, syncStatusTone } from "../statusText"
import type { OJAccount } from "../api"

defineProps<{
  rows: Array<{
    meta: OjPlatformPresentation
    account: OJAccount | null
    authorizationActive?: boolean
  }>
}>()

defineEmits<{
  bind: [meta: OjPlatformPresentation]
  rebind: [meta: OjPlatformPresentation, account: OJAccount]
  unbind: [account: OJAccount]
  syncState: [account: OJAccount]
  manageAuth: [meta: OjPlatformPresentation]
}>()

const lastSyncText = (account: OJAccount): string => {
  if (account.last_success_at) return "上次同步 " + formatMonthDayTime(account.last_success_at)
  if (account.pending_full_sync) return "等待全量同步"
  return "尚未同步"
}

/** 品牌色只在 theme.css 定义；这里把 CSS 变量通过 data-platform 交给样式表 */
</script>

<style scoped>
.oj-list {
  display: flex;
  flex-direction: column;
}
.oj-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  padding: 14px 0;
}
.oj-main {
  min-width: 0;
  flex: 1;
}
.oj-title {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.oj-sub {
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.oj-note {
  margin: 6px 0 0;
}
.oj-acts {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}
@media (max-width: 640px) {
  .oj-row {
    flex-direction: column;
  }
  .oj-acts {
    width: 100%;
    justify-content: flex-end;
  }
}
</style>
