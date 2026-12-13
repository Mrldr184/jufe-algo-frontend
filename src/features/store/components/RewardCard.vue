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
        <AppButton
          size="sm"
          :disabled="!affordable"
          :title="affordable ? undefined : '积分不足'"
          @click="affordable && $emit('redeem', reward)"
        >
          {{ affordable ? "兑换" : `还差 ${missingPoints(points, reward)}` }}
        </AppButton>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** 文创商品卡：商品图 + 名称 + 所需积分 + 兑换按钮。 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import { canRedeem, formatPoints, missingPoints } from "../format"
import type { StoreReward } from "../types"

const props = defineProps<{ reward: StoreReward; points: number }>()
defineEmits<{ redeem: [reward: StoreReward] }>()

const affordable = computed(() => canRedeem(props.points, props.reward))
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
  font-size: 14px;
  font-weight: var(--fw-bold);
}
.reward-desc {
  margin-top: 4px;
  color: var(--ink-3);
  font-size: 12px;
  line-height: 18px;
  min-height: 36px;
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
  font-size: 14px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  color: var(--accent);
}
</style>
