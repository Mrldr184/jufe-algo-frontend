<template>
  <div class="card">
    <div class="card-b toolbar">
      <div class="seg-tabs" role="tablist" aria-label="排行榜视图">
        <button
          type="button"
          class="t"
          :class="{ on: tab === 'ranking' }"
          role="tab"
          :aria-selected="tab === 'ranking'"
          data-testid="rank-tab-ranking"
          @click="emit('switchTab', 'ranking')"
        >
          排行榜
        </button>
        <button
          type="button"
          class="t"
          :class="{ on: tab === 'classes' }"
          role="tab"
          :aria-selected="tab === 'classes'"
          data-testid="rank-tab-classes"
          @click="emit('switchTab', 'classes')"
        >
          班级总览
        </button>
      </div>

      <template v-if="tab === 'ranking'">
        <label class="field">
          <span class="stat-label">范围</span>
          <select
            :value="scope"
            data-testid="rank-scope"
            @change="emit('scope', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="option in scopeOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>

        <label class="field">
          <span class="stat-label">周期</span>
          <select
            :value="period"
            data-testid="rank-period"
            @change="emit('period', ($event.target as HTMLSelectElement).value)"
          >
            <option value="CAREER">生涯</option>
            <option value="WEEK">本周</option>
          </select>
        </label>
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { RankScopeOption, RankingPeriod, RankingScope } from "@/features/rank"
import type { RankTab } from "../useRankQuery"

defineProps<{
  tab: RankTab
  scope: RankingScope
  period: RankingPeriod
  scopeOptions: RankScopeOption[]
}>()
const emit = defineEmits<{
  switchTab: [tab: RankTab]
  scope: [value: string]
  period: [value: string]
}>()
</script>

<style scoped>
.toolbar {
  align-items: center;
}
.toolbar .field {
  min-width: 160px;
}
</style>
