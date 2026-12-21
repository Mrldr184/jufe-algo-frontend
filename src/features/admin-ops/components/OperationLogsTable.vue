<template>
  <div class="table-wrap">
    <table class="table">
      <thead>
        <tr>
          <th scope="col">时间</th>
          <th scope="col">操作者</th>
          <th scope="col">动作</th>
          <th scope="col" class="hide-640">目标</th>
          <th scope="col" class="hide-640">请求 ID</th>
        </tr>
      </thead>
      <tbody>
        <tr v-if="loading">
          <td colspan="5" class="state">
            <LoadingState title="正在读取操作日志" :height="90" />
          </td>
        </tr>
        <tr v-else-if="errorText">
          <td colspan="5" class="state">
            <ErrorState title="操作日志加载失败" :message="errorText" @retry="$emit('refresh')" />
          </td>
        </tr>
        <tr v-else-if="!rows.length">
          <td colspan="5" class="state" data-testid="operation-logs-empty">
            <EmptyState icon="search" title="没有匹配的操作日志" description="换个筛选条件试试">
              <AppButton size="sm" @click="$emit('refresh')">刷新</AppButton>
            </EmptyState>
          </td>
        </tr>
        <tr
          v-for="log in rows"
          v-else
          :key="log.id"
          class="log-row"
          tabindex="0"
          data-testid="operation-log-row"
          @click="$emit('detail', log)"
          @keydown.enter.prevent="$emit('detail', log)"
          @keydown.space.prevent="$emit('detail', log)"
        >
          <td class="num time">{{ formatAuditTime(log.created_at) }}</td>
          <td>
            <span class="actor">
              <LongText :text="actorName(log)" />
              <span class="badge other">{{ actorRoleLabel(log) }}</span>
            </span>
          </td>
          <td>
            <LongText :text="actionLabel(log.action)" :title="log.action" />
          </td>
          <td class="hide-640">
            <LongText :text="targetText(log)" :title="targetTitle(log)" />
          </td>
          <td class="hide-640">
            <LongText :text="log.request_id || '—'" :title="log.request_id || ''" />
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
/**
 * 操作日志表格（W5 ADM/OPS 审计只读）。
 *
 * 没有复用 AppTable：本表要求**整行可点**打开详情抽屉（键盘 Enter / Space 同效），
 * AppTable 不暴露 <tr> 级插槽；表格视觉与 AppTable 同源（行高 40、卡内横向滚动、五态内嵌）。
 * actor_role 是操作时的角色快照，为空表示系统任务。
 */
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import {
  actionLabel,
  actorName,
  actorRoleLabel,
  formatAuditTime,
  targetText,
  targetTitle,
} from "../format"
import type { OperationLog } from "../api"

withDefaults(
  defineProps<{
    rows: OperationLog[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ detail: [log: OperationLog]; refresh: [] }>()
</script>

<style scoped>
.table-wrap {
  width: 100%;
  overflow-x: auto;
}
.table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--fs-sm);
}
.table th,
.table td {
  padding: 0 12px;
  border-bottom: 1px solid var(--line-soft);
  text-align: left;
  color: var(--ink-2);
  white-space: nowrap;
}
.table th {
  height: var(--th-h);
  font-size: var(--fs-xs);
  font-weight: var(--fw-medium);
  color: var(--ink-2);
  background: var(--card-2);
  border-bottom-color: var(--line);
}
.table td {
  height: var(--row-h);
  line-height: var(--lh-sm);
}
.table .num {
  font-variant-numeric: tabular-nums;
}
@media (max-width: 640px) {
  .table {
    table-layout: fixed;
  }
  .time {
    width: auto;
    color: var(--ink-2);
  }
}
.table .state {
  padding: 0;
  white-space: normal;
}
.log-row {
  cursor: pointer;
}
.log-row:hover {
  background: var(--card-2);
}
.log-row:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.time {
  width: 152px;
  color: var(--ink-2);
}
.actor {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  max-width: 100%;
}
</style>
