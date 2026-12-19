<template>
  <ul class="bars" data-testid="report-bars">
    <li v-for="bar in bars" :key="bar.key" class="bar-row" data-testid="report-bar">
      <span class="stat-label bar-label" :title="barTitle(bar)">{{ bar.label }}</span>
      <span class="bar-track" aria-hidden="true">
        <span class="bar-fill" :style="{ width: barWidth(bar.value) }"></span>
      </span>
      <span class="stat-label bar-value" data-testid="report-bar-value">
        {{ barValueText(bar) }}
      </span>
    </li>
  </ul>
</template>

<script setup lang="ts">
/** 计数条：条宽只是 value/max 的视觉比例；数值与 share 原样取自后端。 */
import { computed } from "vue"
import type { ReportBar } from "../../reportApi"

const props = defineProps<{ bars: readonly ReportBar[] }>()

const maxValue = computed(() => Math.max(0, ...props.bars.map((bar) => bar.value)))

const barWidth = (value: number): string => {
  if (!maxValue.value || value <= 0) return "0%"
  return Math.max(2, Math.round((value / maxValue.value) * 100)) + "%"
}

const barValueText = (bar: ReportBar): string => {
  const value = String(bar.value)
  if (bar.share === null || bar.share === undefined || !Number.isFinite(bar.share)) return value
  return `${value} · ${bar.share.toFixed(1)}%`
}

const barTitle = (bar: ReportBar): string =>
  bar.detail ? `${bar.label} · ${bar.detail}` : bar.label
</script>

<style scoped>
.bars {
  display: flex;
  flex-direction: column;
  gap: var(--sp-1);
  margin: 0;
  padding: 0;
  list-style: none;
  min-width: 0;
}
.bar-row {
  display: grid;
  grid-template-columns: minmax(0, 180px) minmax(0, 1fr) auto;
  align-items: center;
  gap: var(--sp-3);
  padding: var(--sp-1) 0;
  min-width: 0;
}
.bar-label {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}
.bar-track {
  display: block;
  height: 8px;
  min-width: 0;
  border-radius: var(--r-pill);
  background: var(--card-2);
  overflow: hidden;
}
.bar-fill {
  display: block;
  height: 100%;
  border-radius: var(--r-pill);
  background: var(--accent);
}
.bar-value {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
@media (max-width: 640px) {
  .bar-row {
    grid-template-columns: minmax(0, 116px) minmax(0, 1fr) auto;
    gap: var(--sp-2);
  }
}
</style>
