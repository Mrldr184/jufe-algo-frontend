<template>
  <section
    class="card home-heatmap hhm-card"
    data-testid="home-heatmap"
    :aria-busy="loading && heatmap ? 'true' : undefined"
  >
    <div class="card-h hhm-head">
      <div class="card-t">年度热力图</div>
      <div class="card-s hhm-sub">
        {{ displayMode === "AC" ? "按每日 AC 题数" : "按每日提交次数" }}
        <template v-if="acUnavailable"> · 每日 AC 明细不可用（力扣采样）</template>
      </div>
      <div class="r hhm-controls">
        <div class="hhm-switch" role="group" aria-label="年份">
          <AppButton
            v-for="option in years"
            :key="option"
            size="sm"
            :variant="year === option ? 'primary' : 'default'"
            :aria-pressed="year === option"
            :data-testid="'heatmap-year-' + option"
            @click="setYear(option)"
            >{{ option }} 年</AppButton
          >
        </div>
        <div class="hhm-switch" role="group" aria-label="统计口径">
          <AppButton
            size="sm"
            :variant="mode === 'SUBMIT' ? 'primary' : 'default'"
            :aria-pressed="mode === 'SUBMIT'"
            data-testid="heatmap-mode-submit"
            @click="setMode('SUBMIT')"
            >提交</AppButton
          >
          <AppButton
            size="sm"
            :variant="mode === 'AC' ? 'primary' : 'default'"
            :aria-pressed="mode === 'AC'"
            data-testid="heatmap-mode-ac"
            @click="setMode('AC')"
            >AC</AppButton
          >
        </div>
      </div>
    </div>

    <div class="card-b">
      <ErrorState v-if="errorText" title="热力图加载失败" :message="errorText" @retry="load" />

      <LoadingState
        v-else-if="loading && !heatmap"
        title="正在读取热力图"
        subtitle=""
        :height="120"
      />

      <template v-else-if="heatmap">
        <HomeHeatmapGrid :cells="cells" :year="displayYear" :kind-label="kindLabel" />
        <p v-if="acUnavailable" class="note" data-testid="heatmap-aggregate-note">
          {{ AGGREGATE_ONLY_TEXT }}模式：该账号存在无每日明细的平台（力扣），这些平台的每日 AC
          不计入。
        </p>
        <p v-else-if="totalsText" class="note">{{ totalsText }}</p>
      </template>

      <EmptyState
        v-else
        title="没有热力图数据"
        description="同步一次 OJ 数据后再来看看"
        icon="inbox"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
/**
 * 首页年度热力图：整年区间 + 提交 / AC + 今年 / 去年。
 *
 * 不复用训练页 StatsHeatmapCard：首页需要年份切换、读数和键盘移动；
 * 独立实现可让训练页继续沿用 v3.12 的共享热力图基线。
 */
import { computed, onMounted } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import {
  AGGREGATE_ONLY_TEXT,
  heatmapAcUnavailable,
  nullableCountText,
  type HeatmapMode,
} from "@/features/stats"
import { useAuthStore } from "@/shared/stores/auth"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import HomeHeatmapGrid from "./HomeHeatmapGrid.vue"
import { buildHomeHeatmapCells } from "./grid"
import { useHomeHeatmap } from "./useHomeHeatmap"

const auth = useAuthStore()
const { years, year, mode, heatmap, loading, errorText, load, setMode, setYear } = useHomeHeatmap(
  () => auth.user?.id ?? null,
)

onMounted(() => {
  void load()
})

useActivationRefresh(load)

const yearOf = (value: string | undefined): number => {
  const parsed = Number((value ?? "").slice(0, 4))
  return Number.isInteger(parsed) && parsed > 1970 ? parsed : 0
}
const displayYear = computed(() => yearOf(heatmap.value?.to) || year.value)
const displayMode = computed<HeatmapMode>(() => heatmap.value?.mode ?? mode.value)
const kindLabel = computed(() => (displayMode.value === "AC" ? "AC" : "提交"))
const acUnavailable = computed(() => heatmapAcUnavailable(heatmap.value?.availability))
const cells = computed(() =>
  buildHomeHeatmapCells(
    displayYear.value,
    (heatmap.value?.days ?? []).map((day) => ({
      date: day.date,
      count: displayMode.value === "AC" ? (day.ac ?? null) : day.submits,
    })),
  ),
)
const totalsText = computed(() => {
  const totals = heatmap.value?.totals
  if (!totals) return ""
  return (
    "合计提交 " + nullableCountText(totals.submits) + " · 合计 AC " + nullableCountText(totals.ac)
  )
})
</script>
