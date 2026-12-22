<template>
  <div class="ct-view">
    <div class="ct-section-head">
      <div class="ct-section-copy">
        <h2 class="ct-section-title">比赛日历</h2>
        <p class="ct-section-desc">各平台近期赛程，时间均为北京时间。</p>
      </div>
    </div>

    <ContestCalendarFilterBar
      :platform="platform"
      :phase="phase"
      @update:platform="onPlatform"
      @update:phase="onPhase"
      @reset="reset"
    />

    <div v-if="errorText" class="card ct-state-card">
      <div class="card-b">
        <ErrorState title="赛历加载失败" :message="errorText" @retry="emit('refresh')" />
      </div>
    </div>
    <LoadingState
      v-else-if="loading && rows.length === 0"
      title="正在读取赛历"
      subtitle=""
      :height="120"
    />
    <div v-else-if="isEmpty" class="card ct-state-card">
      <div class="card-b">
        <EmptyState
          :title="emptyTitle"
          :description="emptyDescription"
          icon="trophy"
          data-testid="calendar-empty"
        >
          <AppButton
            v-if="hasActiveFilters"
            size="sm"
            variant="primary"
            data-testid="calendar-empty-reset"
            @click="reset"
          >
            重置筛选
          </AppButton>
          <AppButton
            size="sm"
            :variant="hasActiveFilters ? 'default' : 'primary'"
            data-testid="calendar-empty-records"
            @click="emit('go-records')"
          >
            查看比赛记录
          </AppButton>
        </EmptyState>
      </div>
    </div>
    <ContestCalendarList v-else :rows="rows" :loading="loading" />

    <CursorPager
      :has-prev="hasPrev"
      :has-next="hasNext"
      :depth="depth"
      :disabled="loading"
      @prev="emit('prev')"
      @next="emit('next')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from "vue"
import {
  ContestCalendarFilterBar,
  ContestCalendarList,
  type CalendarEntry,
  type CalendarQuery,
  type ContestPhase,
  type ContestPlatformValue,
} from "@/features/contest"
import AppButton from "@/shared/ui/AppButton.vue"
import CursorPager from "@/shared/ui/CursorPager.vue"
import EmptyState from "@/shared/ui/states/EmptyState.vue"
import ErrorState from "@/shared/ui/states/ErrorState.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"

const props = withDefaults(
  defineProps<{
    rows: CalendarEntry[]
    loading?: boolean
    errorText?: string
    hasPrev: boolean
    hasNext: boolean
    depth: number
    loaded: boolean
  }>(),
  { loading: false, errorText: "" },
)

const emit = defineEmits<{
  query: [patch: Partial<CalendarQuery>]
  refresh: []
  prev: []
  next: []
  "go-records": []
}>()

const platform = ref<ContestPlatformValue | undefined>(undefined)
const phase = ref<ContestPhase | undefined>(undefined)
const hasActiveFilters = computed(() => platform.value !== undefined || phase.value !== undefined)

const onPlatform = (value: ContestPlatformValue | undefined): void => {
  if (value === platform.value) return
  platform.value = value
  emit("query", { platform: value })
}

const onPhase = (value: ContestPhase | undefined): void => {
  if (value === phase.value) return
  phase.value = value
  emit("query", { phase: value })
}

const reset = (): void => {
  if (!hasActiveFilters.value) return
  platform.value = undefined
  phase.value = undefined
  emit("query", { platform: undefined, phase: undefined })
}

const isEmpty = computed(
  () => props.loaded && !props.loading && !props.errorText && props.rows.length === 0,
)
const emptyTitle = computed(() =>
  hasActiveFilters.value ? "没有符合条件的赛程" : "近期还没有赛程",
)
const emptyDescription = computed(() =>
  hasActiveFilters.value
    ? "换个平台或阶段筛选试试。"
    : "当前时间范围内还没有平台赛程，稍后再来看看。",
)
</script>
