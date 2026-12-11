<template>
  <div class="oj-list">
    <div
      v-for="row in rows"
      :key="row.meta.platform"
      class="oj-row"
      data-testid="oj-row"
      :data-platform="row.meta.platform"
    >
      <div class="oj-main">
        <div class="oj-title">
          <i class="pdot" :data-platform="row.meta.platform"></i>
          <span class="oj-name">{{ row.meta.label }}</span>
          <span v-if="row.meta.needsPlugin" class="st wait" data-testid="needs-plugin">需插件</span>
          <span v-if="row.account" class="st" :class="syncStatusTone(row.account.status)">
            {{ syncStatusText(row.account.status) }}
          </span>
        </div>
        <div class="oj-sub">
          <template v-if="row.account">
            <span class="mono">{{ row.account.username }}</span>
            <span class="sep">·</span>
            <span>{{ syncModeText(row.account.mode) }}</span>
            <span class="sep">·</span>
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
        <p class="oj-note">{{ row.meta.note }}</p>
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
            variant="danger"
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
 * 洛谷/QOJ 标「需插件」；力扣说明仅中国站 + 仅生涯汇总。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import { platformColorVarOf } from "@/shared/utils/platform"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { syncModeText, syncStatusText, syncStatusTone, type PlatformMeta } from "../constants"
import type { OJAccount } from "../api"

defineProps<{
  rows: Array<{ meta: PlatformMeta; account: OJAccount | null; authorizationActive?: boolean }>
}>()

defineEmits<{
  bind: [meta: PlatformMeta]
  rebind: [meta: PlatformMeta, account: OJAccount]
  unbind: [account: OJAccount]
  syncState: [account: OJAccount]
  manageAuth: [meta: PlatformMeta]
}>()

const lastSyncText = (account: OJAccount): string => {
  if (account.last_success_at) return "上次同步 " + formatMonthDayTime(account.last_success_at)
  if (account.pending_full_sync) return "等待全量同步"
  return "尚未同步"
}

/** 品牌色只在 theme.css 定义；这里把 CSS 变量通过 data-platform 交给样式表 */
const colorOf = platformColorVarOf
void colorOf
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
  border-bottom: 1px solid var(--line);
}
.oj-row:last-child {
  border-bottom: 0;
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
.oj-name {
  font-size: 14px;
  font-weight: var(--fw-medium);
  color: var(--ink);
}
.oj-sub {
  margin-top: 6px;
  font-size: 12px;
  color: var(--ink-2);
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}
.oj-sub .mono {
  font-family: var(--mono);
}
.sep {
  color: var(--ink-3);
}
.oj-note {
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--ink-3);
}
.oj-acts {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}
.pdot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
  background: var(--ink-3);
}
.pdot[data-platform="CODEFORCES"] {
  background: var(--oj-codeforces);
}
.pdot[data-platform="ATCODER"] {
  background: var(--oj-atcoder);
}
.pdot[data-platform="NOWCODER"] {
  background: var(--oj-nowcoder);
}
.pdot[data-platform="LUOGU"] {
  background: var(--oj-luogu);
}
.pdot[data-platform="LEETCODE"] {
  background: var(--oj-leetcode);
}
.pdot[data-platform="QOJ"] {
  background: var(--oj-qoj);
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
