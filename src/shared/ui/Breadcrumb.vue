<template>
  <nav class="breadcrumb" aria-label="面包屑">
    <ol class="crumb-list">
      <li v-for="(item, index) in items" :key="index" class="crumb-item">
        <RouterLink v-if="item.to && index < items.length - 1" class="crumb-link" :to="item.to">{{
          item.label
        }}</RouterLink>
        <h1
          v-else-if="index === items.length - 1"
          class="crumb-current"
          aria-current="page"
          data-testid="crumb-current"
        >
          {{ item.label }}
        </h1>
        <span v-else class="crumb-label">{{ item.label }}</span>
        <span v-if="index < items.length - 1" class="crumb-sep" aria-hidden="true">/</span>
      </li>
    </ol>
  </nav>
</template>

<script setup lang="ts">
/**
 * 面包屑（PR1 外壳）：层级一行，末级就是页面标题。
 *
 * - 末级渲染成 `h1.crumb-current`（页面里不再有第二个 h1），带 `aria-current="page"`；
 * - 祖先项只有给了 `to` 才渲染成链接，其余仍是纯文本；
 * - 只有一个条目时，整个面包屑就是一行标题，没有多余层级；
 * - 视觉只用 theme.css token，不写死色值。
 */
import { RouterLink } from "vue-router"
import type { Crumb } from "./crumbs"

defineProps<{ items: Crumb[] }>()
</script>

<style scoped>
.breadcrumb {
  min-width: 0;
}
.crumb-list {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.crumb-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  min-width: 0;
  font-size: var(--fs-xs);
  line-height: var(--lh-xs);
  color: var(--ink-2);
}
.crumb-link {
  color: var(--ink-3);
  text-decoration: none;
  overflow-wrap: anywhere;
}
.crumb-link:hover {
  color: var(--accent);
}
.crumb-link:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
  border-radius: 4px;
}
.crumb-label {
  color: var(--ink-2);
  font-weight: var(--fw-medium);
  overflow-wrap: anywhere;
}
.crumb-current {
  margin: 0;
  font-size: var(--fs-2xl);
  line-height: var(--lh-2xl);
  font-weight: var(--fw-bold);
  color: var(--ink);
  overflow-wrap: anywhere;
}
.crumb-sep {
  color: var(--ink-3);
}
@media (max-width: 640px) {
  .crumb-current {
    font-size: var(--fs-xl);
    line-height: var(--lh-xl);
  }
}
</style>
