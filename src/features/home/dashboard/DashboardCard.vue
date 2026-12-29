<template>
  <section class="home-stats" data-testid="home-dashboard" aria-labelledby="home-stats-title">
    <div class="home-stats-head">
      <h2 id="home-stats-title" class="home-stats-title" data-testid="home-stats-title">
        我的数据统计
      </h2>
      <p v-if="hasSwitchable" class="home-stats-hint" data-testid="home-stats-hint">
        <span class="home-stats-hint-hover">悬停或聚焦卡片看提交数</span>
        <span class="home-stats-hint-touch">点按卡片切换 AC / 提交</span>
      </p>
      <LoadingState
        v-else-if="showInitialLoading"
        class="home-stats-status"
        title="正在读取数据统计"
        subtitle=""
        :height="0"
      />
    </div>

    <div v-if="errorText" class="card home-stats-state">
      <ErrorState title="数据统计加载失败" :message="errorText" @retry="load" />
    </div>

    <div v-else-if="showInitialLoading" class="home-stats-skeleton" aria-hidden="true">
      <div class="home-stat-grid">
        <div v-for="slot in 6" :key="slot" class="home-stat home-stat-ghost">
          <div class="home-stat-head">
            <span class="home-stat-ghost-line home-stat-ghost-kicker"></span>
            <span v-if="slot !== 2" class="home-stat-switch home-stat-ghost-switch"></span>
          </div>
          <div class="home-stat-body home-stat-ghost-body">
            <span class="home-stat-ghost-line home-stat-ghost-label"></span>
            <span class="home-stat-ghost-line home-stat-ghost-value"></span>
            <span class="home-stat-ghost-line home-stat-ghost-foot"></span>
          </div>
        </div>
      </div>
      <p class="note home-stats-ghost-note">
        <span class="home-stat-ghost-line home-stat-ghost-note-line"></span>
      </p>
    </div>

    <div v-else-if="isEmpty" class="card home-stats-state">
      <EmptyState
        title="还没有刷题数据"
        description="绑定 OJ 账号并同步后，这里会显示你的 AC 与提交数据"
        icon="inbox"
      />
    </div>

    <template v-else-if="metrics">
      <div
        class="home-stat-grid"
        data-testid="home-dashboard-metrics"
        :aria-busy="loading ? 'true' : undefined"
      >
        <DashboardStatCard v-for="item in cards" :key="item.key" :item="item" />
      </div>
      <p v-if="excludedNote" class="note" data-testid="dashboard-availability-note">
        {{ excludedNote }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页「我的数据统计」：六张卡按固定顺序展示生涯 / 今日 / 本年 / 本月 / 本周 AC，
 * 其中五张可逐卡切到提交次数（状态机在 DashboardStatCard 内，总题数卡不切换）。
 * 数据全部来自 /statistics/overview；缺失显示「—」，上期为 0 的对比显示「— 较上期 0 次」。
 */
import { computed, onMounted } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import DashboardStatCard from "./DashboardStatCard.vue"
import { availabilityNoteOf, buildDashboardCards } from "./format"
import { useDashboard } from "./useDashboard"

const auth = useAuthStore()
const { metrics, loading, errorText, isEmpty, load } = useDashboard(() => auth.user?.id ?? null)

const showInitialLoading = computed(() => loading.value && !metrics.value && !errorText.value)
const cards = computed(() => (metrics.value ? buildDashboardCards(metrics.value) : []))
const showingCards = computed(() => Boolean(metrics.value) && !errorText.value && !isEmpty.value)
const hasSwitchable = computed(
  () => showingCards.value && cards.value.some((card) => card.alternate !== null),
)
const excludedNote = computed(() => (metrics.value ? availabilityNoteOf(metrics.value) : ""))

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>
