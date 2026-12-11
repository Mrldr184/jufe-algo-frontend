<template>
  <div class="card">
    <div class="card-h">
      <div class="card-t">赞助档位</div>
      <div class="card-s">累计金额达到即享对应权益，高档包含低档</div>
    </div>
    <div class="card-b">
      <div class="tiers">
        <div v-for="tier in tiers" :key="tier.key" class="tier" :class="`tone-${tier.tone}`">
          <div class="tier-name">{{ tier.name }}</div>
          <div class="tier-amount">≥ {{ formatAmount(tier.threshold) }}</div>
          <ul class="tier-benefits">
            <li v-for="benefit in tier.benefits" :key="benefit">{{ benefit }}</li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { FundingTier } from "../types"
import { formatAmount } from "../tier"

defineProps<{ tiers: FundingTier[] }>()
</script>

<style scoped>
.tiers {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 12px;
}
.tier {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--r-card);
  background: var(--card-2);
}
.tier-name {
  font-size: 14px;
  font-weight: var(--fw-bold);
}
.tier-amount {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--ink-3);
  font-variant-numeric: tabular-nums;
}
.tier-benefits {
  margin: 0;
  padding-left: 16px;
  color: var(--ink-2);
  font-size: 12px;
  line-height: 20px;
}
.tone-ok .tier-name {
  color: var(--ok);
}
.tone-warn .tier-name {
  color: var(--warn);
}
.tone-accent .tier-name {
  color: var(--accent);
}
.tone-bad .tier-name {
  color: var(--bad);
}
@media (max-width: 1024px) {
  .tiers {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .tiers {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
