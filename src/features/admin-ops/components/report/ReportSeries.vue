<template>
  <div
    v-if="series.length"
    class="series report-series"
    :class="{ 'series--dense': series.length > 10 }"
    data-testid="report-series"
  >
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
          <span
            class="chart-value"
            :class="{ 'chart-value--wide': String(point.submits).length > 3 }"
          >
            {{ point.submits }}
          </span>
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
          <span class="chart-label chart-label--screen" :title="point.date">{{
            labelOf(index)
          }}</span>
          <span
            v-if="isDense"
            class="chart-label chart-label--print"
            :title="point.date"
            aria-hidden="true"
            >{{ printLabelOf(index) }}</span
          >
        </div>
      </div>
    </div>
    <div class="series-details" data-testid="report-series-details">
      <AppButton
        size="sm"
        variant="ghost"
        class="series-toggle"
        :aria-expanded="detailOpen"
        data-testid="report-series-toggle"
        @click="detailOpen = !detailOpen"
      >
        查看每日数据表
      </AppButton>
      <div
        class="series-table"
        :class="{ 'series-table--collapsed': !detailOpen }"
        data-testid="report-series-table"
      >
        <AppTable :columns="tableColumns" :rows="tableRows" :row-key="rowKey" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 每日活跃趋势：柱高仅为 submits 的视觉比例；每日数据表常驻 DOM，仅屏幕折叠。 */
import { computed, ref } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import AppTable, { type TableColumn } from "@/shared/ui/AppTable.vue"
import type { ReportSeriesPoint } from "../../reportApi"

const props = defineProps<{ series: readonly ReportSeriesPoint[]; title: string }>()

const detailOpen = ref(false)

const maxSubmits = computed(() => Math.max(1, ...props.series.map((point) => point.submits)))
const axisMid = computed(() => Math.ceil(maxSubmits.value / 2))
const chartLabel = computed(() => props.title || "每日活跃趋势")
const isDense = computed(() => props.series.length > 10)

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

/**
 * 打印标签节流：密排时只保留间隔足够的日期（首尾必显），由全局打印样式切换显示；
 * 屏幕仍用上面的隔日标签。间隔随列数放宽，尾标签与前一个锚点至少隔两列。
 */
const printLabelAnchors = computed<Set<number>>(() => {
  const total = props.series.length
  const anchors = new Set<number>()
  if (total === 0 || total <= 10) return anchors
  anchors.add(0)
  anchors.add(total - 1)
  const step = total >= 25 ? 5 : total >= 19 ? 4 : 3
  for (let index = step; index < total - 1; index += step) {
    if (total - 1 - index >= 2) anchors.add(index)
  }
  return anchors
})

const printLabelOf = (index: number): string => {
  if (!isDense.value || !printLabelAnchors.value.has(index)) return ""
  return props.series[index]?.date.slice(5) ?? ""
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
.series-toggle {
  color: var(--ink-2);
}
.series-table {
  margin-top: var(--sp-2);
  min-width: 0;
}
@media screen {
  .series-table--collapsed {
    display: none;
  }
  .chart-label--print {
    display: none;
  }
}
</style>
