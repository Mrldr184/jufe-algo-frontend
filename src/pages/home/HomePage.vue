<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <HomeOnboarding />

    <div class="home-cards" data-testid="home-cards">
      <div class="home-top">
        <DashboardCard />
      </div>
      <div class="home-main">
        <HomeHeatmapCard />
        <RecentSubmissionsCard />
        <RecentContestsCard />
      </div>
      <aside class="home-rail">
        <HomeRankingCard />
        <AnnouncementsCard />
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页（P04）：我的数据统计六卡 → 主栏年度热力图 / 我的提交 / 平台最近比赛 → 右栏排行榜 / 公告。
 *
 * 页面只编排卡片顺序，不取数：每张卡在自己的 feature 目录完成请求与五态。
 */
import {
  AnnouncementsCard,
  DashboardCard,
  HomeHeatmapCard,
  HomeOnboarding,
  HomeRankingCard,
  RecentContestsCard,
  RecentSubmissionsCard,
} from "@/features/home"
import PageHeader from "@/shared/ui/PageHeader.vue"

const crumbs = [{ label: "主页" }]
</script>

<style scoped>
.home-cards {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: var(--gap);
  align-items: start;
  min-width: 0;
}
.home-top {
  grid-column: 1 / -1;
  min-width: 0;
}
.home-main,
.home-rail {
  display: flex;
  flex-direction: column;
  gap: var(--gap);
  min-width: 0;
}
@media (max-width: 1200px) {
  .home-cards {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
