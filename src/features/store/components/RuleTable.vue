<template>
  <div class="card">
    <div class="card-h">
      <div class="card-t">积分获取规则</div>
      <div class="card-s">月赛前五十名，从高到低递减</div>
    </div>
    <div class="card-b">
      <div class="rule-grid">
        <div v-for="rule in rules" :key="rule.rank" class="rule-item">
          <span class="rule-rank" :class="rule.rank <= 3 ? `top-${rule.rank}` : ''">
            第 {{ rule.rank }} 名
          </span>
          <span class="rule-points">+{{ rule.points }}</span>
        </div>
      </div>
      <div class="rule-bands">
        <div v-for="band in bands" :key="band.label" class="rule-item">
          <span class="rule-rank">{{ band.label }}</span>
          <span class="rule-points">+{{ band.points }}</span>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 月赛积分规则表（前三名高亮）。 */
import type { MonthlyPointRule, PointBand } from "../types"

defineProps<{ rules: MonthlyPointRule[]; bands: PointBand[] }>()
</script>

<style scoped>
.rule-grid {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}
.rule-bands {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 12px;
}
.rule-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 12px;
  border: 1px solid var(--line-soft);
  border-radius: var(--r-ctl);
  background: var(--card-2);
}
.rule-rank {
  color: var(--ink-2);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
}
.rule-points {
  font-family: var(--mono);
  font-size: var(--fs-lg);
  line-height: var(--lh-lg);
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  color: var(--ink);
}
.rule-rank.top-1,
.rule-rank.top-2,
.rule-rank.top-3 {
  color: var(--warn);
  font-weight: var(--fw-bold);
}
.top-1 + .rule-points,
.top-2 + .rule-points,
.top-3 + .rule-points {
  color: var(--warn);
}
@media (max-width: 640px) {
  .rule-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
