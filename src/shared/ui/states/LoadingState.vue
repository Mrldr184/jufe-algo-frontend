<template>
  <div
    class="card loading-state"
    data-testid="loading-state"
    :class="{ 'is-revealed': revealed }"
    :style="{ opacity: revealed ? 1 : 0 }"
  >
    <div class="card-h">
      <div class="card-t">{{ title }}</div>
      <div v-if="subtitle" class="card-s">{{ subtitle }}</div>
      <div class="r">
        <span class="spin" aria-hidden="true"></span>
        <span>加载中</span>
      </div>
    </div>
    <div class="card-b">
      <div class="load-b" :style="{ height: `${height}px` }" aria-hidden="true"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDelayedLoading } from "@/shared/composables/useDelayedLoading"

const { revealed } = useDelayedLoading()

withDefaults(
  defineProps<{
    title?: string
    subtitle?: string
    height?: number
  }>(),
  {
    title: "加载中",
    subtitle: "",
    height: 150,
  },
)
</script>
