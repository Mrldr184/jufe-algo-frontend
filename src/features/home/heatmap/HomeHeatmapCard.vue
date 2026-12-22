<template>
  <div class="home-heatmap" data-testid="home-heatmap">
    <StatsHeatmapCard
      :heatmap="heatmap"
      :mode="mode"
      :loading="loading"
      :error-text="errorText"
      title="年度热力图"
      :year="year"
      :year-options="years"
      @retry="load"
      @mode="setMode"
      @year="setYear"
    />
  </div>
</template>

<script setup lang="ts">
/** 首页年度热力图：复用 stats 域热力图卡，补年份切换与整年取数。 */
import { onMounted } from "vue"
import { StatsHeatmapCard } from "@/features/stats"
import { useAuthStore } from "@/shared/stores/auth"
import { useActivationRefresh } from "@/shared/utils/activationRefresh"
import { useHomeHeatmap } from "./useHomeHeatmap"

const auth = useAuthStore()
const { years, year, mode, heatmap, loading, errorText, load, setMode, setYear } = useHomeHeatmap(
  () => auth.user?.id ?? null,
)

onMounted(() => {
  void load()
})

useActivationRefresh(load)
</script>
