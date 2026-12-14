<template>
  <section v-if="summary" class="strip summary" data-testid="leetcode-summary">
    <span class="m">
      <i
        class="pdot"
        :style="{ background: platformColorVarOf('LEETCODE') }"
        aria-hidden="true"
      ></i>
      <span class="label">{{ platformLabelOf("LEETCODE") }} · 生涯 AC</span>
      <b class="num" data-testid="leetcode-summary-solved" :data-solved="summary.solved ?? ''">{{
        summary.solvedText
      }}</b>
    </span>
    <template v-if="summary.delta !== null">
      <i class="sep" aria-hidden="true"></i>
      <span class="gap-cell" data-testid="leetcode-summary-delta" :data-delta="summary.delta">
        <span class="lb">近 24h</span>
        <b class="up">{{ summary.deltaText }}</b>
      </span>
    </template>
    <i class="sep" aria-hidden="true"></i>
    <span
      class="gap-cell"
      data-testid="leetcode-summary-observed-at"
      :data-observed-at="summary.observedAt"
    >
      <span class="lb">上次汇总</span>
      <b>{{ summary.observedAtText }}</b>
    </span>
  </section>
</template>

<script setup lang="ts">
/**
 * 力扣汇总条：生涯 AC / 近 24h +K / 上次汇总时间。
 *
 * 是否出现、要不要显示 +K 都由 leetcodeSummaryOf 决定：没有基线时不渲染 delta 段，
 * 未绑定或没有快照时整条不出现（不使用 0 或占位符冒充缺失数据）。
 * 数值与时间用 data-* 暴露原值，方便行为测试只断言数据语义。
 */
import { platformColorVarOf, platformLabelOf } from "@/shared/utils/platform"
import type { LeetCodeSummary } from "../leetcodeSummary"

defineProps<{ summary: LeetCodeSummary }>()
</script>

<style scoped>
.summary {
  min-width: 0;
}
.m {
  gap: 6px;
}
.label {
  white-space: nowrap;
}
.num {
  font-variant-numeric: tabular-nums;
}
.up {
  color: var(--ok);
  font-variant-numeric: tabular-nums;
}
.gap-cell {
  min-width: 0;
}
</style>
