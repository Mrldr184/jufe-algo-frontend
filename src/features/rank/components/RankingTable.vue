<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.user_id ?? '')"
    empty-title="还没有排名数据"
    empty-description="换个范围或周期试试"
    @retry="$emit('retry')"
  >
    <template v-if="$slots.empty" #empty>
      <slot name="empty" />
    </template>
    <template #cell-rank="{ row }">
      <span class="rank">{{ nullableCountText(row.rank as number | null | undefined) }}</span>
    </template>
    <template #cell-name="{ row }">
      <LongText :text="String(row.name ?? '') || String(row.username ?? '')" />
    </template>
    <template #cell-class="{ row }">
      <LongText :text="String(row.class_name ?? '') || '—'" />
    </template>
    <template #cell-team="{ row }">
      <LongText :text="String(row.team_name ?? '') || '—'" />
    </template>
    <template #cell-score="{ row }">
      <span class="num">{{ nullableCountText(row.score as number | null | undefined) }}</span>
    </template>
    <template #cell-week="{ row }">
      <!-- 周增量缺失时显示「—」而不是 0（契约：null 表示没有这项数据） -->
      <span class="num">{{ nullableCountText(row.week_score as number | null | undefined) }}</span>
    </template>
    <template #cell-last="{ row }">
      <span class="muted">{{ formatMonthDayTime(row.last_submit_at) }}</span>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/**
 * 排行榜表格（W3e-04）：数值列 tabular-nums；null/undefined 一律「—」，不 fallback 成 0。
 * 判空必须发生在转数字之前——Number(null) === 0，先转再判就分辨不出「没有数据」。
 * 空态默认只给标题；页面可传 #empty 插槽放「刷新」等动作（由调用方决定动作与权限）。
 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText } from "@/shared/utils/nullable"
import { RANK_SCORE_TITLE } from "../constants"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ retry: [] }>()

const columns: TableColumn[] = [
  { key: "rank", title: "名次", align: "right" },
  { key: "name", title: "姓名" },
  { key: "class", title: "班级" },
  { key: "team", title: "团队" },
  { key: "score", title: RANK_SCORE_TITLE, align: "right" },
  { key: "week", title: "本周", align: "right" },
  { key: "last", title: "最近提交" },
]
</script>

<style scoped>
.rank {
  font-variant-numeric: tabular-nums;
  font-weight: var(--fw-num);
  color: var(--ink);
}
.num {
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}
</style>
