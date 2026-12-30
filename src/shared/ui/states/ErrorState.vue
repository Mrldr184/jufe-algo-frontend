<template>
  <div class="err" data-testid="error-state">
    <span class="ic">
      <CircleAlert :size="18" :stroke-width="1.75" aria-hidden="true" />
    </span>
    <span class="msg">
      <b>{{ title }}</b>
      <template v-if="message"> · {{ message }}</template>
    </span>
    <AppButton size="sm" class="retry" data-testid="error-retry" @click="$emit('retry')">{{
      retryText
    }}</AppButton>
  </div>
</template>

<script setup lang="ts">
import { CircleAlert } from "@lucide/vue"
import AppButton from "@/shared/ui/AppButton.vue"

withDefaults(
  defineProps<{
    title?: string
    message?: string
    retryText?: string
  }>(),
  {
    title: "加载失败",
    message: "",
    retryText: "重试",
  },
)

defineEmits<{ retry: [] }>()
</script>

<style scoped>
.msg {
  min-width: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  overflow-wrap: anywhere;
}

.msg b {
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  font-weight: var(--fw-medium);
}

.retry {
  margin-left: auto;
  flex: none;
}
</style>
