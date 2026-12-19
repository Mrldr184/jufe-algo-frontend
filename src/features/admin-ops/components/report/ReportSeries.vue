<template>
  <div v-if="series.length" class="series" data-testid="report-series">
    <div class="chart">
      <div class="chart-axis" aria-hidden="true">
        <span>{{ maxSubmits }}</span>
        <span>{{ axisMid }}</span>
        <span>0</span>
      </div>
      <div
        class="chart-body"
        role="group"
        tabindex="0"
        :aria-label="chartLabel"
        data-testid="report-series-chart"
      >
        <div
          v-for="(point, index) in series"
          :key="point.date"
          class="chart-col"
          data-testid="report-series-point"
        >
          <span class="chart-value">{{ point.submits }}</span>
          <div class="chart-track">
            <span
              v-if="point.submits > 0"
              class="chart-bar"
              data-testid="report-series-bar"
              :style="{ height: barHeight(point.submits) }"
              :title="point.date + '：' + point.submits + ' 次提交'"
              aria-hidden="true"
            ></span>
          </div>
          <span class="chart-label" :title="point.date">{{ labelOf(index) }}</span>
        </div>
      </div>
    </div>
    <details class="series-details" data-testid="report-series-details">
      <summary>查看每日数据表</summary>
      <AppTable :columns="tableColumns" :rows="tableRows" :row-key="rowKey" />
    </details>
  </div>
  <EmptyState v-else compact title="暂无趋势数据" />
</template>

<script setup lang="ts">
/** 每日活跃趋势：柱高仅为 submits 的视觉比例；可读数据放在 details 内的表格。 */
import { computed } from "vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import type { ReportSeriesPoint } from "../../reportApi"

const props = defineProps<{ series: readonly ReportSeriesPoint[]; title: string }>()

const maxSubmits = computed(() => Math.max(1, ...props.series.map((point) => point.submits)))
const axisMid = computed(() => Math.ceil(maxSubmits.value / 2))
const chartLabel = computed(() => props.title || "每日活跃趋势")

const barHeight = (submits: number): string => {
  if (!Number.isFinite(submits) || submits <= 0) return "0%"
  return Math.max(2, Math.round((submits / maxSubmits.value) * 100)) + "%"
}

/** 周报 7 点全显标签；长序列隔日显示，避免标签互相覆盖 */
const labelOf = (index: number): string => {
  const total = props.series.length
  if (total <= 10 || index % 2 === 0 || index === total - 1) {
    return props.series[index]?.date.slice(5) ?? ""
  }
  return ""
}

const tableColumns: TableColumn[] = [
  { key: "date", title: "日期", primary: true },
  { key: "submits", title: "提交", align: "right" },
  { key: "ac_submits", title: "AC", align: "right" },
  { key: "active_users", title: "活跃成员", align: "right" },
  { key: "solved_pairs", title: "去重 AC", align: "right" },
]

const tableRows = computed<Record<string, unknown>[]>(() =>
  props.series.map((point) => ({
    date: point.date,
    submits: point.submits,
    ac_submits: point.ac_submits,
    active_users: point.active_users,
    solved_pairs: point.solved_pairs,
  })),
)
const rowKey = (row: Record<string, unknown>): string => String(row.date ?? "")
</script>

<style scoped>
.series {
  min-width: 0;
}
.series-details {
  margin-top: var(--sp-3);
  min-width: 0;
}
.series-details summary {
  cursor: pointer;
  color: var(--ink-2);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.series-details[open] summary {
  margin-bottom: var(--sp-2);
}
</style>
