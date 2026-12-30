<template>
  <div class="card rank-toolbar">
    <div class="rank-toolbar-row">
      <div class="seg rank-toolbar-tabs" role="tablist" aria-label="排行榜视图">
        <button
          type="button"
          class="seg-item"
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
          class="seg-item"
          :class="{ on: tab === 'classes' }"
          role="tab"
          :aria-selected="tab === 'classes'"
          data-testid="rank-tab-classes"
          @click="emit('switchTab', 'classes')"
        >
          班级总览
        </button>
      </div>

      <div v-if="tab === 'ranking'" class="rank-toolbar-filters">
        <label class="rank-field">
          <span class="rank-field-label">范围</span>
          <select
            :value="scope"
            aria-label="范围"
            data-testid="rank-scope"
            @change="emit('scope', ($event.target as HTMLSelectElement).value)"
          >
            <option v-for="option in scopeOptions" :key="option.value" :value="option.value">
              {{ option.label }}
            </option>
          </select>
        </label>

        <label class="rank-field">
          <span class="rank-field-label">周期</span>
          <select
            :value="period"
            aria-label="周期"
            data-testid="rank-period"
            @change="emit('period', ($event.target as HTMLSelectElement).value)"
          >
            <option value="CAREER">生涯</option>
            <option value="WEEK">本周</option>
          </select>
        </label>
      </div>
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
