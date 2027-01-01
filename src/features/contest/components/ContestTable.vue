<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.id ?? '')"
    empty-title="没有匹配的比赛"
    empty-description="换个阶段/平台筛选，或先同步 OJ 比赛数据"
    @retry="$emit('refresh')"
  >
    <template #cell-name="{ row }">
      <RouterLink class="link" :to="'/contests/' + String(row.id)" :title="String(row.name ?? '')">
        <LongText :text="String(row.name ?? '')" />
      </RouterLink>
    </template>
    <template #cell-platform="{ row }">{{ platformLabelOf(String(row.platform ?? "")) }}</template>
    <template #cell-phase="{ row }">
      <span
        class="st"
        :class="contestPhaseTone(String(row.phase ?? ''))"
        data-testid="contest-phase"
        :data-phase="String(row.phase ?? '')"
      >
        {{ contestPhaseText(String(row.phase ?? "")) }}
      </span>
    </template>
    <template #cell-start="{ row }">
      <span class="muted">{{ formatMonthDayTime(row.start_at) }}</span>
    </template>
    <template #cell-rank="{ row }">
      <span class="num">{{ officialRankText(row.rank as number | null | undefined) }}</span>
    </template>
    <template #cell-ac="{ row }">
      <span class="num">{{ nullableCountText(row.ac_count as number | null | undefined) }}</span>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/** 比赛列表：阶段色点；rank/ac 为 nullable → 「—」，不渲染成 0 */
import { RouterLink } from "vue-router"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { contestPhaseText, contestPhaseTone } from "../constants"
import { formatMonthDayTime } from "@/shared/utils/datetime"
import { nullableCountText, officialRankText } from "@/shared/utils/nullable"
import { platformLabelOf } from "@/shared/utils/platform"

withDefaults(
  defineProps<{
    rows: Record<string, unknown>[]
    loading?: boolean
    errorText?: string
  }>(),
  { loading: false, errorText: "" },
)

defineEmits<{ refresh: [] }>()

const columns: TableColumn[] = [
  { key: "name", title: "比赛", primary: true },
  { key: "platform", title: "平台", hide: "640" },
  { key: "phase", title: "阶段", width: "64px" },
  { key: "start", title: "开始时间", width: "144px", hide: "640" },
  { key: "rank", title: "官方名次", align: "right", width: "88px", hide: "640" },
  { key: "ac", title: "AC 题数", align: "right", width: "64px" },
]
</script>

<style scoped>
.link {
  display: block;
  min-width: 0;
  color: var(--ink);
  text-decoration: none;
  font-weight: var(--fw-medium);
}
.link:hover {
  color: var(--primary);
}
.num {
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--ink-3);
  font-size: 12px;
}

@media (max-width: 640px) {
  :deep(.table) {
    table-layout: fixed;
  }
}
</style>
