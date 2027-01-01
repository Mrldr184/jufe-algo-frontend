<template>
  <component :is="as" class="me-tag" data-testid="me-badge">我</component>
</template>

<script setup lang="ts">
withDefaults(
  defineProps<{
    /** 徽标容器元素；默认行内 span，可在需要更强语义的容器中覆盖 */
    as?: string
  }>(),
  { as: "span" },
)
</script>
