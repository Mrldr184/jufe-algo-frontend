<template>
  <AppTable
    :columns="columns"
    :rows="rows"
    :loading="loading"
    :error="errorText"
    :row-key="(row) => String(row.id ?? '')"
    empty-title="区间内没有赛历"
    empty-description="调整时间范围，或换个平台看看"
    @retry="$emit('refresh')"
  >
    <template #cell-title="{ row }">
      <a
        v-if="row.url"
        class="link"
        :href="String(row.url)"
        target="_blank"
        rel="noopener noreferrer"
        :title="String(row.title ?? '')"
      >
        <LongText :text="String(row.title ?? '')" />
      </a>
      <LongText v-else :text="String(row.title ?? '')" />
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
    <template #cell-duration="{ row }">
      <span class="muted">{{ durationText(row) }}</span>
    </template>
  </AppTable>
</template>

<script setup lang="ts">
/** 平台赛历：只读；时长取 end-start，缺失时「—」 */
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import LongText from "@/shared/ui/states/LongText.vue"
import { contestDurationText, contestPhaseText, contestPhaseTone } from "../constants"
import { formatMonthDayTime } from "@/shared/utils/datetime"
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
  { key: "title", title: "比赛", primary: true },
  { key: "platform", title: "平台", hide: "640" },
  { key: "phase", title: "阶段", width: "76px" },
  { key: "start", title: "开始时间", width: "144px" },
  { key: "duration", title: "时长", hide: "640" },
]

const durationText = (row: Record<string, unknown>): string =>
  contestDurationText(
    row.start_at as string | null | undefined,
    row.end_at as string | null | undefined,
  )
</script>

<style scoped>
.link {
  color: var(--ink);
  text-decoration: none;
  font-weight: var(--fw-medium);
}
.link:hover {
  color: var(--primary);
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
