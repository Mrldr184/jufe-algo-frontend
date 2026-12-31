<template>
  <nav class="nav" aria-label="主导航" data-testid="sidebar-nav">
    <!-- 菜单唯一来源：src/app/nav.ts（label/icon/route/role/badge）；这里只渲染，不写死页面 -->
    <div v-for="section in sections" :key="section.key" class="nav-section">
      <button
        v-if="section.label"
        class="nav-group"
        type="button"
        :aria-expanded="isGroupOpen(section)"
        :data-testid="'nav-group-' + section.key"
        @click="toggleGroup(section)"
      >
        <span class="nav-group-label">{{ section.label }}</span>
        <span class="nav-chev" :class="{ 'is-open': isGroupOpen(section) }" aria-hidden="true"
          >▾</span
        >
      </button>
      <div
        v-if="!section.label || isGroupOpen(section)"
        class="nav-items"
        :data-testid="'nav-items-' + section.key"
      >
        <RouterLink v-for="item in section.items" :key="item.key" class="nav-item" :to="item.route">
          <span class="nav-item-label">{{ item.label }}</span>
          <span
            v-if="item.badge && badgeText(item.badge)"
            class="nav-badge"
            :data-testid="badgeTestId(item.badge)"
            :title="badgeTitle(item.badge)"
            >{{ badgeText(item.badge) }}</span
          >
        </RouterLink>
      </div>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { RouterLink } from "vue-router"
import type { NavBadgeKey, NavSection } from "@/app/nav"

defineProps<{
  sections: NavSection[]
  isGroupOpen: (section: NavSection) => boolean
  toggleGroup: (section: NavSection) => void
  badgeText: (key: NavBadgeKey) => string
  badgeTestId: (key: NavBadgeKey) => string
  badgeTitle: (key: NavBadgeKey) => string
}>()
</script>

<style scoped>
/* ---------------- 导航分组 ---------------- */
.nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 auto;
  min-height: 0;
  /* 抽屉/桌面高度不足时导航区自己滚动：底部账号区保持固定，不被导航项压住。 */
  overflow-y: auto;
  scrollbar-width: thin;
  overscroll-behavior: contain;
}
.nav-section {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nav-group {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink-3);
  font-family: var(--font);
  font-size: var(--fs-2xs);
  line-height: var(--lh-2xs);
  font-weight: var(--fw-medium);
  letter-spacing: 0.04em;
  text-align: left;
  cursor: pointer;
}
.nav-group:hover {
  background: var(--card-2);
  color: var(--ink-2);
}
.nav-group:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.nav-group-label {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nav-chev {
  flex: none;
  font-size: var(--fs-2xs);
  line-height: 1;
  transform: rotate(-90deg);
  transition: transform 0.16s ease;
}
.nav-chev.is-open {
  transform: rotate(0deg);
}
.nav-items {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nav-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 40px;
  padding: 0 12px;
  border-radius: var(--r-ctl);
  color: var(--ink-2);
  text-decoration: none;
  font-size: var(--fs-sm);
  line-height: var(--lh-sm);
  font-weight: var(--fw-body);
  transition:
    background-color 80ms ease,
    color 80ms ease;
}
.nav-item:hover {
  background: var(--card-2);
  color: var(--ink);
}
.nav-item:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.nav-item.router-link-active {
  background: var(--card-2);
  color: var(--accent);
}
.nav-item-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.nav-badge {
  flex: none;
  min-width: 20px;
  height: 20px;
  padding: 0 4px;
  border-radius: var(--r-pill);
  background: var(--bad);
  color: var(--primary-ink);
  font-size: var(--fs-2xs);
  font-weight: var(--fw-bold);
  line-height: 20px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
</style>
