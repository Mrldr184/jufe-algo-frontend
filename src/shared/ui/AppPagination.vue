<template>
  <nav v-if="totalPages > 1" class="pager" aria-label="分页">
    <AppButton
      size="md"
      data-testid="page-prev"
      :disabled="page <= 1 || disabled"
      @click="go(page - 1)"
      >上一页</AppButton
    >
    <span class="info">{{ page }} / {{ totalPages }}</span>
    <AppButton
      size="md"
      data-testid="page-next"
      :disabled="page >= totalPages || disabled"
      @click="go(page + 1)"
      >下一页</AppButton
    >
  </nav>
</template>

<script setup lang="ts">
/**
 * 分页（F06）：服务端分页用的受控组件（page 从 1 开始）。
 * 游标分页（排行榜/提交列表）不要用它 —— 那些用「加载更多」。
 */
import { computed } from "vue"
import AppButton from "@/shared/ui/AppButton.vue"

const props = withDefaults(
  defineProps<{
    page: number
    totalPages: number
    disabled?: boolean
  }>(),
  { disabled: false },
)

const emit = defineEmits<{ "update:page": [page: number] }>()

const page = computed(() => Math.max(1, Number(props.page) || 1))
const totalPages = computed(() => Math.max(1, Number(props.totalPages) || 1))

const go = (next: number): void => {
  const clamped = Math.min(Math.max(1, next), totalPages.value)
  if (clamped !== page.value) emit("update:page", clamped)
}
</script>

<style scoped>
.pager {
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
