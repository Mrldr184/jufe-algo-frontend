<template>
  <div class="card reward-card">
    <div class="reward-img">
      <img :src="reward.image" :alt="reward.name" loading="lazy" />
    </div>
    <div class="card-b">
      <div class="reward-name">{{ reward.name }}</div>
      <div class="reward-desc">{{ reward.description }}</div>
      <div class="reward-foot">
        <span class="reward-cost">{{ formatPoints(reward.cost) }} 积分</span>
        <AppButton size="sm" disabled>兑换暂未开放</AppButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 文创商品卡：商品图、名称、所需积分与兑换入口。 */
import AppButton from "@/shared/ui/AppButton.vue"
import { formatPoints } from "../format"
import type { StoreReward } from "../types"

defineProps<{ reward: StoreReward }>()
</script>

<style scoped>
.reward-card {
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.reward-img {
  aspect-ratio: 1 / 1;
  overflow: hidden;
  background: var(--card-2);
}
.reward-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.reward-name {
  font-size: var(--fs-base);
  line-height: var(--lh-base);
  font-weight: var(--fw-medium);
}
.reward-desc {
  margin-top: 4px;
  color: var(--ink-3);
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  min-height: 40px;
}
.reward-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 12px;
}
.reward-cost {
  font-family: var(--mono);
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}
</style>
