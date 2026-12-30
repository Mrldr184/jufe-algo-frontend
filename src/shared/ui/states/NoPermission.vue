<template>
  <div class="card no-permission" data-testid="no-permission">
    <div class="empty">
      <div class="ic">
        <Lock :size="20" :stroke-width="1.75" aria-hidden="true" />
      </div>
      <h3>{{ title }}</h3>
      <p>{{ description }}</p>
      <div v-if="$slots.default" class="act">
        <slot />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Lock } from "@lucide/vue"

withDefaults(
  defineProps<{
    title?: string
    description?: string
  }>(),
  {
    title: "没有访问权限",
    description: "你当前的角色无权查看这个页面。",
  },
)
</script>

<style scoped>
.no-permission {
  padding: 24px 0;
}
</style>
