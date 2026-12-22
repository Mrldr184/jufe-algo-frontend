<template>
  <section class="card ct-filter-card" data-testid="calendar-filters">
    <div class="card-b ct-filters">
      <ContestPlatformChips
        :model-value="platform"
        test-id="calendar-platform"
        test-id-prefix="calendar-platform"
        @update:model-value="$emit('update:platform', $event)"
      />

      <div class="ct-filter-row" role="group" aria-label="按阶段筛选" data-testid="calendar-phase">
        <span class="ct-filter-label">阶段</span>
        <div class="ct-chips">
          <button
            type="button"
            class="ct-chip t"
            :class="{ on: !phase }"
            :aria-pressed="!phase"
            data-testid="calendar-phase-all"
            @click="$emit('update:phase', undefined)"
          >
            全部阶段
          </button>
          <button
            v-for="item in CONTEST_PHASES"
            :key="item"
            type="button"
            class="ct-chip t"
            :class="{ on: phase === item }"
            :aria-pressed="phase === item"
            :data-testid="'calendar-phase-' + item.toLowerCase()"
            @click="$emit('update:phase', item)"
          >
            {{ contestPhaseText(item) }}
          </button>
        </div>
      </div>

      <div class="ct-filter-foot">
        <span class="ct-hint">默认展示近 7 天至未来 30 天的平台赛程，时间均为北京时间。</span>
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="calendar-filters-reset"
          @click="$emit('reset')"
        >
          重置筛选
        </AppButton>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { CONTEST_PHASES, contestPhaseText } from "../constants"
import type { ContestPhase } from "../api"
import type { ContestPlatformValue } from "../filters"
import AppButton from "@/shared/ui/AppButton.vue"
import ContestPlatformChips from "./ContestPlatformChips.vue"

defineProps<{
  platform?: ContestPlatformValue
  phase?: ContestPhase
}>()

defineEmits<{
  "update:platform": [value: ContestPlatformValue | undefined]
  "update:phase": [value: ContestPhase | undefined]
  reset: []
}>()
</script>
