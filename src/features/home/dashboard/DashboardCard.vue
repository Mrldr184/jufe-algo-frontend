<template>
  <section class="home-stats" data-testid="home-dashboard" aria-labelledby="home-stats-title">
    <div class="home-stats-head">
      <h2 id="home-stats-title" class="home-stats-title" data-testid="home-stats-title">
        我的数据统计
      </h2>
    </div>

    <div v-if="errorText" class="card home-stats-state">
      <ErrorState title="数据统计加载失败" :message="errorText" @retry="load" />
    </div>

    <div v-else-if="loading && !metrics" class="card home-stats-state">
      <LoadingState title="正在读取数据统计" subtitle="" :height="72" />
    </div>

    <div v-else-if="isEmpty" class="card home-stats-state">
      <EmptyState
        title="还没有刷题数据"
        description="绑定 OJ 账号并同步后，这里会显示你的 AC 数据"
        icon="inbox"
      />
    </div>

    <template v-else-if="metrics">
      <div
        class="home-stat-grid"
        data-testid="home-dashboard-metrics"
        :aria-busy="loading ? 'true' : undefined"
      >
        <article
          v-for="item in cards"
          :key="item.key"
          class="home-stat"
          tabindex="0"
          :data-card="item.key"
          :data-direction="item.comparison?.direction"
          :aria-label="dashboardAriaLabel(item)"
        >
          <span class="home-stat-kicker">{{ item.kicker }}</span>
          <span class="home-stat-label">{{ item.label }}</span>
          <b class="home-stat-value num" :data-testid="item.testId" :data-value="item.value ?? ''">
            {{ item.valueText }}
          </b>
          <div v-if="item.comparison" class="home-stat-foot" :title="item.comparison.detail">
            <span
              class="home-stat-delta"
              :data-direction="item.comparison.direction"
              :data-testid="item.testId + '-delta'"
            >
              <span aria-hidden="true">{{ item.comparison.arrow }}</span>
              <span>{{ item.comparison.percentText }}</span>
            </span>
            <span class="home-stat-caption">{{ item.comparison.caption }}</span>
          </div>
        </article>
      </div>
      <p v-if="excludedNote" class="note" data-testid="dashboard-availability-note">
        {{ excludedNote }}
      </p>
    </template>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页「我的数据统计」：六张卡按固定顺序展示生涯 / 今日 / 本年 / 本月 / 本周 AC。
 * 数据全部来自 /statistics/overview；缺失显示「—」，上期为 0 的对比显示「— 较上期 0 次」。
 */
import { computed, onMounted } from "vue"
import { useAuthStore } from "@/shared/stores/auth"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import { availabilityNoteOf, buildDashboardCards, dashboardAriaLabel } from "./format"
import { useDashboard } from "./useDashboard"

const auth = useAuthStore()
const { metrics, loading, errorText, isEmpty, load } = useDashboard(() => auth.user?.id ?? null)

const cards = computed(() => (metrics.value ? buildDashboardCards(metrics.value) : []))
const excludedNote = computed(() => (metrics.value ? availabilityNoteOf(metrics.value) : ""))

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>
