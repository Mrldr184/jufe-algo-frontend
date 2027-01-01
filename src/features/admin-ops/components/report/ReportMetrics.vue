<template>
  <div class="grid-even4 report-metrics" data-testid="report-metrics">
    <div v-for="metric in metrics" :key="metric.key" class="stat-tile metric">
      <div class="stat-label metric-label" data-testid="report-metric-label" :title="metric.label">
        {{ metric.label }}
      </div>
      <div class="stat-value stat-value-lg num" data-testid="report-metric-value">
        {{ formatMetricValue(metric) }}
      </div>
      <div
        v-if="formatMetricComparison(metric)"
        class="stat-label metric-change"
        data-testid="report-metric-change"
      >
        {{ formatMetricComparison(metric) }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 指标块：值/上期/变化全部来自后端，前端只做契约格式化。 */
import type { ReportMetric } from "../../reportApi"
import { formatMetricComparison, formatMetricValue } from "../../reportFormat"

defineProps<{ metrics: readonly ReportMetric[] }>()
</script>

<style scoped>
.metric {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  min-width: 0;
}
.metric-label {
  overflow-wrap: anywhere;
}
.metric-change {
  overflow-wrap: anywhere;
}
</style>
