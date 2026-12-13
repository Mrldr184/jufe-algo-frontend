<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <div class="card banner">
      <img class="banner-img" :src="STORE_COVER" alt="VR 学院 ACM 实验室文创" />
      <div class="banner-art" aria-hidden="true">
        <img class="tree-img" src="/store/tree.png" alt="JUFE · VR College · ACM Lab" />
      </div>
    </div>

    <div v-if="notice" class="card notice" role="status">
      <div class="card-b notice-inner">
        <span>{{ notice }}</span>
        <AppButton size="sm" variant="ghost" @click="notice = ''">知道了</AppButton>
      </div>
    </div>

    <PointsCard :points="DEMO_POINTS" />
    <RuleTable :rules="MONTHLY_POINT_RULES" :bands="POINT_BANDS" />

    <div class="card">
      <div class="card-h">
        <div class="card-t">文创兑换</div>
        <div class="card-s">兑换后自动通知管理员，请凭申请记录联系领取</div>
      </div>
      <div class="card-b">
        <div class="rewards">
          <RewardCard
            v-for="reward in STORE_REWARDS"
            :key="reward.id"
            :reward="reward"
            :points="DEMO_POINTS"
            @redeem="selected = $event"
          />
        </div>
      </div>
    </div>

    <AppModal
      :open="selected !== null"
      :title="selected ? `兑换「${selected.name}」` : ''"
      :width="420"
      @close="selected = null"
    >
      <template v-if="selected">
        <p class="modal-line">
          将消耗 <strong>{{ formatPoints(selected.cost) }}</strong> 积分兑换「{{
            selected.name
          }}」。
        </p>
        <p class="modal-hint">提交后系统会自动通知管理员，请凭申请记录联系管理员领取。</p>
      </template>
      <template #footer>
        <AppButton variant="primary" @click="confirmRedeem">确认兑换</AppButton>
      </template>
    </AppModal>
  </section>
</template>

<script setup lang="ts">
/**
 * 文创商店（/store）：积分展示 + 积分规则 + 文创兑换。
 *
 * 本期积分为示例值、兑换为演示提交；接入后端后替换为真实积分与订单。
 */
import { ref } from "vue"
import {
  DEMO_POINTS,
  MONTHLY_POINT_RULES,
  POINT_BANDS,
  PointsCard,
  RewardCard,
  RuleTable,
  STORE_COVER,
  STORE_REWARDS,
  formatPoints,
  type StoreReward,
} from "@/features/store"
import AppButton from "@/shared/ui/AppButton.vue"
import AppModal from "@/shared/ui/AppModal.vue"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "文创商店" }]

const selected = ref<StoreReward | null>(null)
const notice = ref("")

const confirmRedeem = (): void => {
  if (!selected.value) return
  notice.value = `已提交「${selected.value.name}」的兑换申请，系统已通知管理员；请凭申请记录联系管理员领取。`
  selected.value = null
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
}
.banner {
  display: flex;
  align-items: stretch;
  overflow: hidden;
}
.banner-img {
  flex: 1.6;
  min-width: 0;
  display: block;
  object-fit: cover;
  max-height: 520px;
}
.banner-art {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 24px;
  background: var(--card-2);
  text-align: center;
}
.tree-img {
  width: 94%;
  max-width: 320px;
  height: auto;
}
@media (max-width: 860px) {
  .banner {
    flex-direction: column;
  }
  .banner-img {
    max-height: none;
    width: 100%;
  }
}
.notice-inner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  color: var(--ink-2);
  font-size: 13px;
}
.rewards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.modal-line {
  margin: 0 0 8px;
  color: var(--ink-2);
  font-size: 13px;
  line-height: 20px;
}
.modal-line strong {
  color: var(--accent);
  font-family: var(--mono);
}
.modal-hint {
  margin: 0;
  color: var(--ink-3);
  font-size: 12px;
}
@media (max-width: 860px) {
  .rewards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .rewards {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
