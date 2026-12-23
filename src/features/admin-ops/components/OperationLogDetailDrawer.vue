<template>
  <OpsDrawer
    :open="open"
    title="操作详情"
    :subtitle="log ? actionLabel(log.action) : ''"
    @close="$emit('close')"
  >
    <div v-if="log" class="body" data-testid="log-detail">
      <dl class="meta">
        <div class="f">
          <dt>时间</dt>
          <dd class="mono">{{ formatAuditTime(log.created_at) }}</dd>
        </div>
        <div class="f">
          <dt>操作者</dt>
          <dd>
            <span class="actor">{{ actorName(log) }}</span>
            <span class="badge other">{{ actorRoleLabel(log) }}</span>
          </dd>
        </div>
        <div class="f">
          <dt>操作者 ID</dt>
          <dd class="mono break">{{ log.actor_id || "—" }}</dd>
        </div>
        <div class="f">
          <dt>动作</dt>
          <dd class="break" data-testid="log-detail-action">
            {{ actionLabel(log.action) || "—" }}
          </dd>
        </div>
        <div class="f">
          <dt>动作代码</dt>
          <dd class="mono break" data-testid="log-detail-action-code">{{ log.action || "—" }}</dd>
        </div>
        <div class="f">
          <dt>目标类型</dt>
          <dd class="break">
            {{ targetTypeText(log.target_type) || "—" }}
            <span
              v-if="log.target_type && targetTypeText(log.target_type) !== log.target_type"
              class="mono raw-code"
              >{{ log.target_type }}</span
            >
          </dd>
        </div>
        <div v-if="log.target_type === 'user' && log.target_name" class="f">
          <dt>目标</dt>
          <dd data-testid="log-detail-target-name">{{ log.target_name }}</dd>
        </div>
        <div class="f">
          <dt>目标 ID</dt>
          <dd class="mono break">{{ log.target_id || "—" }}</dd>
        </div>
        <div class="f">
          <dt>请求 ID</dt>
          <dd class="mono break">{{ log.request_id || "—" }}</dd>
        </div>
        <div class="f">
          <dt>日志 ID</dt>
          <dd class="mono break">{{ log.id }}</dd>
        </div>
      </dl>

      <section class="detail">
        <h3 class="detail-t">附加信息（已脱敏）</h3>
        <dl v-if="entries.length" class="kv">
          <div v-for="[key, value] in entries" :key="key" class="kv-row">
            <dt>
              <span :class="{ mono: detailKeyLabel(key) === key }">{{ detailKeyLabel(key) }}</span>
              <span v-if="detailKeyLabel(key) !== key" class="mono key-code">{{ key }}</span>
            </dt>
            <dd class="break">{{ formatDetailValue(value) }}</dd>
          </div>
        </dl>
        <p v-else class="empty" data-testid="log-detail-empty">—</p>
      </section>
    </div>

    <template #footer>
      <AppButton size="sm" variant="primary" @click="$emit('close')">关闭</AppButton>
    </template>
  </OpsDrawer>
</template>

<script setup lang="ts">
/**
 * 操作日志详情抽屉：只读展示审计行的全部字段 + 附加信息键值。
 * 附加信息是后端脱敏后的对象；空对象显示「—」（不显示空卡片）。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import OpsDrawer from "./OpsDrawer.vue"
import {
  actionLabel,
  actorName,
  actorRoleLabel,
  detailEntries,
  detailKeyLabel,
  formatAuditTime,
  formatDetailValue,
  targetTypeText,
} from "../format"
import type { OperationLog } from "../api"

const props = defineProps<{
  open: boolean
  log: OperationLog | null
}>()

defineEmits<{ close: [] }>()

const entries = computed(() => detailEntries(props.log))
</script>

<style scoped>
.body {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.meta {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
}
.f {
  display: flex;
  gap: 12px;
  font-size: 13px;
  line-height: 20px;
}
.f dt {
  flex: none;
  width: 88px;
  color: var(--ink-3);
}
.f dd {
  margin: 0;
  min-width: 0;
  color: var(--ink);
}
.actor {
  margin-right: 8px;
}
.detail {
  border-top: 1px solid var(--line);
  padding-top: 16px;
}
.detail-t {
  margin: 0 0 8px;
  font-size: 12px;
  font-weight: var(--fw-medium);
  color: var(--ink-3);
}
.kv {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.kv-row {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
}
.kv-row dt {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-3);
}
.key-code,
.raw-code {
  color: var(--ink-3);
}
.raw-code {
  margin-left: 6px;
}
.kv-row dd {
  margin: 0;
  font-size: 13px;
  color: var(--ink);
  white-space: pre-wrap;
}
.break {
  overflow-wrap: anywhere;
}
.empty {
  margin: 0;
  color: var(--ink-3);
}
</style>
