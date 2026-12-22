<template>
  <section class="card ct-filter-card" data-testid="contest-filters">
    <div class="card-b ct-filters">
      <div class="ct-search-row">
        <div class="ct-search">
          <input
            class="inp ct-search-input"
            type="search"
            :value="keyword"
            placeholder="搜索比赛名称"
            aria-label="搜索比赛名称"
            autocomplete="off"
            data-testid="contest-search"
            @input="onKeywordInput"
            @keyup.enter="$emit('search')"
          />
          <button
            v-if="keyword"
            type="button"
            class="ct-search-clear t"
            aria-label="清空搜索"
            data-testid="contest-search-clear"
            @click="$emit('clear-search')"
          >
            ×
          </button>
        </div>
        <AppButton
          size="sm"
          variant="ghost"
          data-testid="contest-filters-reset"
          @click="$emit('reset')"
        >
          重置筛选
        </AppButton>
      </div>

      <ContestPlatformChips
        :model-value="platform"
        test-id="contest-platform"
        test-id-prefix="contest-platform"
        @update:model-value="onPlatform"
      />

      <div
        class="ct-filter-row"
        role="group"
        aria-label="按比赛时间筛选"
        data-testid="contest-time"
      >
        <span class="ct-filter-label">比赛时间</span>
        <div class="ct-chips">
          <button
            v-for="item in CONTEST_TIME_PRESETS"
            :key="item.value"
            type="button"
            class="ct-chip t"
            :class="{ on: preset === item.value }"
            :aria-pressed="preset === item.value"
            :data-testid="'contest-time-' + item.value"
            @click="$emit('update:preset', item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>

      <div v-if="preset === 'custom'" class="ct-custom-range">
        <label class="ct-date-field">
          <span>开始日期</span>
          <input
            class="inp"
            type="date"
            :value="customFrom"
            data-testid="contest-time-from"
            @input="onFromInput"
          />
        </label>
        <span class="ct-range-sep" aria-hidden="true">至</span>
        <label class="ct-date-field">
          <span>结束日期</span>
          <input
            class="inp"
            type="date"
            :value="customTo"
            data-testid="contest-time-to"
            @input="onToInput"
          />
        </label>
        <p v-if="customError" class="ct-range-error" role="alert" data-testid="contest-time-error">
          {{ customError }}
        </p>
        <p v-else class="ct-hint">按北京时间自然日筛选，含起止当天。</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { CONTEST_TIME_PRESETS, type ContestPlatformValue, type ContestTimePreset } from "../filters"
import AppButton from "@/shared/ui/AppButton.vue"
import ContestPlatformChips from "./ContestPlatformChips.vue"

defineProps<{
  keyword: string
  platform?: ContestPlatformValue
  preset: ContestTimePreset
  customFrom: string
  customTo: string
  customError: string
}>()

const emit = defineEmits<{
  "update:keyword": [value: string]
  "update:platform": [value: ContestPlatformValue | undefined]
  "update:preset": [value: ContestTimePreset]
  "update:customFrom": [value: string]
  "update:customTo": [value: string]
  search: []
  "clear-search": []
  reset: []
}>()

const inputValue = (event: Event): string => (event.target as HTMLInputElement).value
const onKeywordInput = (event: Event): void => emit("update:keyword", inputValue(event))
const onPlatform = (value: ContestPlatformValue | undefined): void => emit("update:platform", value)
const onFromInput = (event: Event): void => emit("update:customFrom", inputValue(event))
const onToInput = (event: Event): void => emit("update:customTo", inputValue(event))
</script>
