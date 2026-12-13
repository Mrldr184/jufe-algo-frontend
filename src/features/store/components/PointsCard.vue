<template>
  <div class="card points-card">
    <div class="card-b points-inner">
      <div class="points-main">
        <div class="points-label">我的积分</div>
        <div class="points-value">{{ formatPoints(points) }}</div>
      </div>
      <p class="points-note">每月一赛，前十名获得积分；攒够了就能兑换下方文创。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 积分卡：展示当前积分与获取口径。 */
import { formatPoints } from "../format"

defineProps<{ points: number }>()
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
  font-size: 13px;
}
.points-value {
  margin-top: 4px;
  font-family: var(--mono);
  font-size: 32px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}
.points-note {
  margin: 0;
  max-width: 420px;
  color: var(--ink-3);
  font-size: 12px;
  line-height: 18px;
}
</style>
