<template>
  <nav v-if="hasPrev || hasNext" class="cursor-pager" aria-label="分页">
    <AppButton
      size="md"
      data-testid="cursor-prev"
      :disabled="!hasPrev || disabled"
      @click="$emit('prev')"
      >上一页</AppButton
    >
    <span class="info" data-testid="cursor-depth" :data-depth="depth">第 {{ depth }} 页</span>
    <AppButton
      size="md"
      data-testid="cursor-next"
      :disabled="!hasNext || disabled"
      @click="$emit('next')"
      >下一页</AppButton
    >
  </nav>
</template>

<script setup lang="ts">
/**
 * 游标分页控件（《接口怎么走》 #5：不返回 total，只有 next/prev 链接）。
 *
 * 与 AppPagination 的分工：那个用于服务端页码类接口（page/totalPages）；
 * 本组件用于游标类接口（next/prev 是否为空决定按钮可用性）。
 */
import AppButton from "@/shared/ui/AppButton.vue"

withDefaults(
  defineProps<{
    hasPrev: boolean
    hasNext: boolean
    depth: number
    disabled?: boolean
  }>(),
  { disabled: false },
)

defineEmits<{ prev: []; next: [] }>()
</script>

<style scoped>
.cursor-pager {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 12px;
}
.info {
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
  font-variant-numeric: tabular-nums;
}
</style>
