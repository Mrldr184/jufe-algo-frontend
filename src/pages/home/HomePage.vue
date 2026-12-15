<template>
  <section class="page">
    <PageHeader :crumbs="crumbs" />

    <HomeOnboarding />

    <div class="home-cards" data-testid="home-cards">
      <component
        :is="card.component"
        v-for="card in cards"
        :key="card.key"
        :class="'home-card-' + card.key"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页（P04）：四张可编排卡片 + 新手引导。
 *
 * 卡片顺序只在 cards 数组维护：仪表盘 → 公告 → 我的提交 → 平台最近比赛；
 * 以后调整顺序 = 挪一行。页面不发请求：每张卡在自己的 feature 目录取数并渲染五态。
 */
import type { Component } from "vue"
import {
  AnnouncementsCard,
  DashboardCard,
  HomeOnboarding,
  RecentContestsCard,
  RecentSubmissionsCard,
} from "@/features/home"
import PageHeader from "@/shared/ui/PageHeader.vue"

interface HomeCard {
  key: string
  component: Component
}

const crumbs = [{ label: "主页" }]

const cards: HomeCard[] = [
  { key: "dashboard", component: DashboardCard },
  { key: "announcements", component: AnnouncementsCard },
  { key: "submissions", component: RecentSubmissionsCard },
  { key: "contests", component: RecentContestsCard },
]
</script>

<style scoped>
.home-cards {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 340px;
  gap: var(--gap);
  align-items: start;
  min-width: 0;
}
.home-card-dashboard {
  grid-area: dash;
  min-width: 0;
}
.home-card-announcements {
  grid-area: ann;
  min-width: 0;
}
.home-card-submissions {
  grid-area: subs;
  min-width: 0;
}
.home-card-contests {
  grid-area: contests;
  min-width: 0;
}
@media (min-width: 861px) {
  .home-cards {
    grid-template-areas:
      "dash dash"
      "subs ann"
      "subs contests";
  }
}
@media (max-width: 860px) {
  .home-cards {
    grid-template-columns: minmax(0, 1fr);
  }
  .home-card-dashboard,
  .home-card-announcements,
  .home-card-submissions,
  .home-card-contests {
    grid-area: auto;
  }
}
</style>
