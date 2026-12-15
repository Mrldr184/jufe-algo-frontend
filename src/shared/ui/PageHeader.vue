<template>
  <header class="page-header" data-testid="page-header">
    <Breadcrumb v-if="crumbs.length" :items="crumbs" />
    <div v-if="$slots.default" class="page-head-actions">
      <slot />
    </div>
  </header>
</template>

<script setup lang="ts">
/**
 * 页面头（PR1 外壳）：面包屑（末级即标题）+ 右侧操作插槽。
 *
 * - 不再单独渲染 h1 / 副标题：`crumbs` 的最后一项本身就是页面标题，
 *   同一文案不会在页面上出现两次；
 * - 只有一项 crumbs 时就是一行标题，没有多余层级；
 * - 右侧操作走默认插槽（刷新 / 筛选 / 新建等），由页面决定。
 */
import Breadcrumb from "./Breadcrumb.vue"
import type { Crumb } from "./crumbs"

defineProps<{
  /** 面包屑：最后一项是当前页（无 to），同时作为页面标题 */
  crumbs: Crumb[]
}>()
</script>

<style scoped>
.page-header {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 4px;
}
.page-head-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  flex: none;
  margin-left: auto;
}
@media (max-width: 640px) {
  .page-head-actions {
    margin-left: 0;
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
