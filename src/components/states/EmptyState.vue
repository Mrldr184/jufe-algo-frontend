<template>
  <div class="empty">
    <div class="ic">
      <font-awesome-icon :icon="iconName" aria-hidden="true" />
    </div>
    <h3>{{ title }}</h3>
    <p v-if="description">{{ description }}</p>
    <div v-if="$slots.default" class="act">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from "vue"

const props = withDefaults(
  defineProps<{
    title: string
    description?: string
    icon?: "inbox" | "trophy" | "lock" | "search"
  }>(),
  {
    description: "",
    icon: "inbox",
  },
)

const ICON_MAP = {
  inbox: "fa-solid fa-inbox",
  trophy: "fa-solid fa-trophy",
  lock: "fa-solid fa-lock",
  search: "fa-solid fa-magnifying-glass",
} as const

const iconName = computed(() => ICON_MAP[props.icon])
</script>
