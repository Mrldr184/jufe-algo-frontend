<template>
  <span class="long-text" :class="{ block }" :title="titleAttr">
    <slot>{{ text }}</slot>
  </span>
</template>

<script setup lang="ts">
/**
 * 长文本统一组件（DESIGN_SYSTEM 五态 / v11）：
 * - 默认单行省略 + 原生 title（悬停看全文）
 * - 数值列不要用它（数值列不省略）
 * - 表格里用 block 撑满单元格宽度
 */
import { computed } from "vue"

const props = withDefaults(
  defineProps<{
    /** 直接传文本（也可用默认插槽） */
    text?: string
    /** 自定义 title（默认取 text） */
    title?: string
    /** 独占一行/撑满容器 */
    block?: boolean
  }>(),
  {
    text: "",
    title: "",
    block: false,
  },
)

const titleAttr = computed(() => props.title || props.text || undefined)
</script>

<style scoped>
.long-text {
  display: inline-block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  vertical-align: bottom;
}
.long-text.block {
  display: block;
  width: 100%;
}
</style>
