<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <div class="card banner">
      <img class="banner-img" :src="STORE_COVER" alt="VR 学院 ACM 实验室文创" />
      <div class="banner-art" aria-hidden="true">
        <img class="tree-img" src="/store/tree.webp" alt="" />
      </div>
    </div>

    <div v-if="IS_DEMO" class="demo-note" data-testid="store-demo-note">
      当前为示例数据：我的积分与商品均为演示；兑换入口暂未开放，不会提交申请、不会扣除积分，也不会通知管理员。
    </div>

    <PointsCard :points="DEMO_POINTS" :demo="IS_DEMO" />
    <RuleTable :rules="MONTHLY_POINT_RULES" :bands="POINT_BANDS" />

    <div class="card">
      <div class="card-h">
        <div class="card-t">文创商品</div>
        <div class="card-s">兑换入口暂未开放；接入后端后开放申请</div>
      </div>
      <div class="card-b">
        <div class="rewards" data-testid="store-rewards">
          <RewardCard v-for="reward in STORE_REWARDS" :key="reward.id" :reward="reward" />
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
/** 本期积分为示例值，兑换入口暂未开放；接入后端后替换为真实积分与订单。 */
import {
  DEMO_POINTS,
  IS_DEMO,
  MONTHLY_POINT_RULES,
  POINT_BANDS,
  PointsCard,
  RewardCard,
  RuleTable,
  STORE_COVER,
  STORE_REWARDS,
} from "@/features/store"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "文创商店" }]
</script>

<style scoped>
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
.rewards {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
@media (max-width: 860px) {
  .banner {
    flex-direction: column;
  }
  .banner-img {
    max-height: none;
    width: 100%;
  }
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
