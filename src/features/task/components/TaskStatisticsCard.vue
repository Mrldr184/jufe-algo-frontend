<template>
  <div class="card" data-testid="task-stats">
    <div class="card-h">
      <div class="card-t">任务统计</div>
      <div class="r">
        <span class="st" :class="fromSnapshot ? 'none' : 'ok'" data-testid="task-stats-source">
          数据来源：{{ fromSnapshot ? "归档快照（只读）" : "实时判定" }}
        </span>
      </div>
    </div>
    <div class="card-b">
      <LoadingState v-if="loading" title="任务统计" :height="90" />
      <ErrorState
        v-else-if="errorText"
        title="统计加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />
      <template v-else-if="statistics">
        <div class="summary">
          <div class="metric">
            <span class="lb">完成人数</span>
            <span class="v num">{{ statistics.done_members }}</span>
          </div>
          <div class="metric">
            <span class="lb">成员总数</span>
            <span class="v num">{{ statistics.total_members }}</span>
          </div>
          <div class="metric">
            <span class="lb">完成率</span>
            <span class="v num" data-testid="task-stats-completion-rate">{{
              statistics.total_members === 0 ? "—" : nullablePercentText(statistics.completion_rate)
            }}</span>
          </div>
          <div class="metric">
            <span class="lb">{{ fromSnapshot ? "快照生成" : "统计生成" }}</span>
            <span class="v time">{{ formatTaskDateTime(statistics.generated_at) }}</span>
          </div>
        </div>
        <p v-if="fromSnapshot" class="snapshot-note">
          该任务已归档：统计来自归档快照，成员与完成状态已冻结，不再实时判定。
        </p>
        <AppTable
          :columns="columns"
          :rows="statistics.items as unknown as Record<string, unknown>[]"
          :row-key="(row) => String(row.item_id ?? '')"
          empty-title="没有题项"
          empty-description="该任务没有题项统计"
        >
          <template #cell-type="{ row }">{{ itemTypeText(row.type) }}</template>
          <template #cell-doneCount="{ row }">
            <span class="num-value">{{ row.done_count ?? 0 }}</span>
          </template>
        </AppTable>
      </template>
      <EmptyState v-else title="暂无统计" description="统计结果不可用" compact />
    </div>
  </div>
</template>

<script setup lang="ts">
/** 任务统计卡（P18）：完成人数/完成率 + 题项级完成数；ARCHIVED 明示归档快照。 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import { nullablePercentText } from "@/shared/utils/nullable"
import type { TaskStatistics } from "../api"
import { TASK_ITEM_TYPE_TEXT } from "../constants"
import { formatTaskDateTime } from "../datetime"

withDefaults(
  defineProps<{
    statistics: TaskStatistics | null
    loading?: boolean
    errorText?: string
    fromSnapshot?: boolean
  }>(),
  { loading: false, errorText: "", fromSnapshot: false },
)

defineEmits<{ retry: [] }>()

const columns: TableColumn[] = [
  { key: "label", title: "题项" },
  { key: "type", title: "类型" },
  { key: "doneCount", title: "完成人数", align: "right" },
]

const itemTypeText = (type: unknown): string =>
  TASK_ITEM_TYPE_TEXT[type as keyof typeof TASK_ITEM_TYPE_TEXT] ?? String(type ?? "")
</script>

<style scoped>
.summary {
  display: flex;
  flex-wrap: wrap;
  gap: 16px 32px;
  padding: 8px 0 12px;
}
.metric {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 96px;
}
.lb {
  font-size: 12px;
  color: var(--ink-3);
}
.v {
  font-size: 18px;
  font-weight: var(--fw-bold);
  color: var(--ink);
  line-height: 1.2;
}
.v.time {
  font-size: 13px;
  font-weight: var(--fw-body);
  font-variant-numeric: tabular-nums;
  color: var(--ink-2);
}
.num {
  font-variant-numeric: tabular-nums;
}
.num-value {
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
  color: var(--ink-2);
}
.snapshot-note {
  margin: 0 0 12px;
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card-2);
  color: var(--ink-3);
  font-size: 12px;
}
</style>
