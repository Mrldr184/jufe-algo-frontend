<template>
  <div
    class="ct-filter-row"
    role="group"
    :aria-label="'按' + label + '筛选'"
    :data-testid="testId || undefined"
  >
    <span class="ct-filter-label">{{ label }}</span>
    <div class="ct-chips">
      <button
        type="button"
        class="ct-chip t"
        :class="{ on: !modelValue }"
        :aria-pressed="!modelValue"
        :data-testid="testIdPrefix + '-all'"
        @click="$emit('update:modelValue', undefined)"
      >
        全部平台
      </button>
      <button
        v-for="value in CONTEST_PLATFORM_FILTERS"
        :key="value"
        type="button"
        class="ct-chip t"
        :class="{ on: modelValue === value }"
        :aria-pressed="modelValue === value"
        :data-testid="testIdPrefix + '-' + value.toLowerCase()"
        @click="$emit('update:modelValue', value)"
      >
        {{ platformLabelOf(value) }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CONTEST_PLATFORM_FILTERS, type ContestPlatformValue } from "../filters"
import { platformLabelOf } from "@/shared/utils/platform"

withDefaults(
  defineProps<{
    modelValue?: ContestPlatformValue
    label?: string
    testId?: string
    testIdPrefix?: string
  }>(),
  { label: "平台", testId: "", testIdPrefix: "contest-platform" },
)

defineEmits<{ "update:modelValue": [value: ContestPlatformValue | undefined] }>()
</script>
