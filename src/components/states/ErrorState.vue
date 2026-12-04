<template>
  <div class="err">
    <span class="ic">
      <font-awesome-icon icon="fa-solid fa-circle-exclamation" aria-hidden="true" />
    </span>
    <span class="msg">
      <b>{{ title }}</b>
      <template v-if="message"> · {{ message }}</template>
    </span>
    <AppButton size="sm" class="retry" @click="$emit('retry')">{{ retryText }}</AppButton>
  </div>
</template>

<script setup lang="ts">
import AppButton from "@/components/ui/AppButton.vue"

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
  overflow-wrap: anywhere;
}

.retry {
  margin-left: auto;
  flex: none;
}
</style>
