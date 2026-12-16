<template>
  <div class="card points-card">
    <div class="card-b points-inner">
      <div class="points-main">
        <div class="points-label">{{ demo ? "我的积分（示例）" : "我的积分" }}</div>
        <div class="points-value">{{ formatPoints(points) }}</div>
      </div>
      <p class="points-note">每月一赛，前 50 名按名次获得积分。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 积分卡：展示当前积分与获取口径。 */
import { formatPoints } from "../format"

defineProps<{ points: number; demo?: boolean }>()
</script>

<style scoped>
.points-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.points-label {
  color: var(--ink-2);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.points-value {
  margin-top: 4px;
  font-family: var(--mono);
  font-size: var(--fs-4xl);
  line-height: var(--lh-4xl);
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}
.points-note {
  margin: 0;
  max-width: 420px;
  color: var(--ink-3);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
</style>
