<template>
  <div class="card" data-testid="task-stats">
    <div class="card-h">
      <div class="card-t">作业/任务统计</div>
      <div class="r">
        <span class="st" :class="fromSnapshot ? 'none' : 'ok'" data-testid="task-stats-source">
          数据来源：{{ fromSnapshot ? "归档快照（只读）" : "实时判定" }}
        </span>
      </div>
    </div>
    <div class="card-b">
      <LoadingState v-if="loading" title="作业/任务统计" :height="90" />
      <ErrorState
        v-else-if="errorText"
        title="统计加载失败"
        :message="errorText"
        @retry="$emit('retry')"
      />
      <template v-else-if="statistics">
        <div class="summary grid-even4">
          <div class="metric">
            <span class="stat-label">完成人数</span>
            <span class="stat-value stat-value-lg num">{{ statistics.done_members }}</span>
          </div>
          <div class="metric">
            <span class="stat-label">成员总数</span>
            <span class="stat-value stat-value-lg num">{{ statistics.total_members }}</span>
          </div>
          <div class="metric">
            <span class="stat-label">完成率</span>
            <span class="stat-value stat-value-lg num" data-testid="task-stats-completion-rate">{{
              statistics.total_members === 0 ? "—" : nullablePercentText(statistics.completion_rate)
            }}</span>
          </div>
          <div class="metric">
            <span class="stat-label">{{ fromSnapshot ? "快照生成" : "统计生成" }}</span>
            <span class="cell-sub num">{{ formatTaskDateTime(statistics.generated_at) }}</span>
          </div>
        </div>
        <p v-if="fromSnapshot" class="note">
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
          <template #cell-label="{ row }">
            <LongText :text="String(row.label ?? '')" block />
            <span class="cell-sub only-640">{{ itemTypeText(row.type) }}</span>
          </template>
          <template #cell-doneCount="{ row }">
            <span class="num">{{ row.done_count ?? 0 }}</span>
          </template>
        </AppTable>
      </template>
      <EmptyState v-else title="暂无统计" description="统计结果不可用" compact />
    </div>
  </div>
</template>

<script setup lang="ts">
/** 任务统计卡：完成人数/完成率 + 题项级完成数；ARCHIVED 明示归档快照。 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import LongText from "@/shared/ui/states/LongText.vue"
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
  { key: "type", title: "类型", hide: "640" },
  { key: "doneCount", title: "完成人数", align: "right", width: "96px" },
]

const itemTypeText = (type: unknown): string =>
  TASK_ITEM_TYPE_TEXT[type as keyof typeof TASK_ITEM_TYPE_TEXT] ?? String(type ?? "")
</script>

<style scoped>
.metric {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.summary {
  margin-bottom: 12px;
}
@media (max-width: 640px) {
  .grid-even4 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
