<template>
  <aside
    class="sidebar"
    :class="{ 'is-open': open, 'is-collapsed': collapsed }"
    aria-label="侧栏"
    data-testid="app-sidebar"
  >
    <div class="sb-head">
      <!-- 折叠态：只留 logo，点它直接展开（一步；图标是 button，不导航） -->
      <button
        v-if="collapsed"
        class="sb-logo"
        type="button"
        aria-label="展开侧栏菜单"
        title="展开侧栏菜单"
        data-testid="sidebar-logo"
        @click="emit('expand')"
      >
        <img class="brand-img" :src="logoUrl" alt="" />
        <PanelLeft class="sb-logo-icon" :size="18" :stroke-width="1.75" aria-hidden="true" />
      </button>
      <RouterLink v-else class="sb-brand" to="/" data-testid="sidebar-brand">
        <img class="brand-img" :src="logoUrl" alt="" />
        <span class="brand-txt">JUFE Algo</span>
      </RouterLink>

      <button
        v-if="!collapsed"
        ref="collapseToggleEl"
        class="sb-toggle"
        type="button"
        aria-label="折叠侧栏"
        title="折叠侧栏"
        data-testid="sidebar-collapse"
        @click="emit('collapse')"
      >
        <PanelLeft :size="18" :stroke-width="1.75" aria-hidden="true" />
      </button>
    </div>

    <Transition name="sb-fade">
      <AppSidebarNav
        v-if="!collapsed"
        :sections="navSections"
        :is-group-open="isGroupOpen"
        :toggle-group="toggleGroup"
        :badge-text="badgeText"
        :badge-test-id="badgeTestId"
        :badge-title="badgeTitle"
      />
    </Transition>

    <Transition name="sb-fade">
      <AppAccountMenu
        v-if="!collapsed"
        :account-open="accountOpen"
        :theme-label="themeLabel"
        :display-name="displayName"
        :avatar-initial="avatarInitial"
        @toggle-account="emit('toggleAccount')"
        @close-account="emit('closeAccount')"
        @cycle-theme="emit('cycleTheme')"
        @logout="emit('logout')"
      />
    </Transition>
  </aside>
</template>

<script setup lang="ts">
import { nextTick, ref, watch } from "vue"
import { RouterLink } from "vue-router"
import { PanelLeft } from "@lucide/vue"
import type { NavBadgeKey, NavSection } from "@/app/nav"
import AppAccountMenu from "./AppAccountMenu.vue"
import AppSidebarNav from "./AppSidebarNav.vue"

const props = defineProps<{
  open: boolean
  collapsed: boolean
  accountOpen: boolean
  navSections: NavSection[]
  isGroupOpen: (section: NavSection) => boolean
  toggleGroup: (section: NavSection) => void
  badgeText: (key: NavBadgeKey) => string
  badgeTestId: (key: NavBadgeKey) => string
  badgeTitle: (key: NavBadgeKey) => string
  displayName: string
  avatarInitial: string
  themeLabel: string
}>()
const emit = defineEmits<{
  expand: []
  collapse: []
  toggleAccount: []
  closeAccount: []
  cycleTheme: []
  logout: []
}>()

/** public 静态资源用字符串绑定，避免被当作模块解析（vite/vitest 下更稳） */
const logoUrl = "/jufe-emblem.png"
/** 展开态「折叠侧栏」按钮：展开后把焦点放回这里，键盘用户不用从文档头重新 Tab */
const collapseToggleEl = ref<HTMLButtonElement | null>(null)

watch(
  () => props.collapsed,
  (now, before) => {
    if (before && !now) {
      // 折叠态 logo 与展开态按钮是不同节点：展开后主动把焦点放到「折叠侧栏」。
      void nextTick(() => {
        collapseToggleEl.value?.focus()
      })
    }
  },
)
</script>

<style scoped>
/* ---------------- 侧栏：固定 260，自身滚动，不随内容区滚动 ---------------- */
.sidebar {
  flex: 0 0 260px;
  width: 260px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 12px 16px;
  border-right: 1px solid var(--line);
  background: var(--bg-2);
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
  transition:
    width 0.16s var(--ds-ease),
    flex-basis 0.16s var(--ds-ease);
}
.sidebar.is-collapsed {
  flex-basis: 72px;
  width: 72px;
  padding: 12px 8px 16px;
}
.sb-head {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
  padding-bottom: 8px;
}
.sb-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1;
  min-width: 0;
  color: var(--ink);
  text-decoration: none;
}
.brand-img {
  width: 30px;
  height: 30px;
  flex: none;
  border-radius: var(--r-ctl);
  background: var(--card);
  object-fit: contain;
}
.sb-logo > .brand-img,
.sb-logo > .sb-logo-icon {
  grid-area: 1 / 1;
}
.sb-logo > .brand-img {
  transition: opacity 80ms ease;
}
.sb-logo-icon {
  color: var(--ink-2);
  opacity: 0;
  pointer-events: none;
  transition: opacity 80ms ease;
}
.brand-txt {
  font-size: var(--fs-md);
  line-height: var(--lh-md);
  font-weight: var(--fw-bold);
  letter-spacing: 0.2px;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sb-logo {
  position: relative;
  display: grid;
  place-items: center;
  /* 折叠态整条 rail 都能点：热区从 40×40 扩到 rail 宽，降低「点不准」 */
  width: 100%;
  height: 40px;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  cursor: pointer;
  animation: sb-logo-in 120ms var(--ds-ease);
}
.sb-logo:hover {
  background: var(--card-2);
}
.sb-logo:hover > .brand-img,
.sb-logo:focus-visible > .brand-img {
  opacity: 0;
}
.sb-logo:hover > .sb-logo-icon,
.sb-logo:focus-visible > .sb-logo-icon {
  opacity: 1;
  color: var(--ink);
}

.sb-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink-3);
  cursor: pointer;
  transition:
    background-color 80ms ease,
    color 80ms ease;
}
.sb-toggle:hover {
  background: var(--card-2);
  color: var(--ink);
}
.sb-toggle:focus-visible,
.sb-logo:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

.sb-fade-enter-active,
.sb-fade-leave-active {
  transition: opacity var(--ds-dur) var(--ds-ease);
}
.sb-fade-leave-active {
  pointer-events: none;
}
.sb-fade-enter-from,
.sb-fade-leave-to {
  opacity: 0;
}
@keyframes sb-logo-in {
  from {
    opacity: 0;
  }
}

@media (max-width: 860px) {
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 60;
    width: 260px;
    flex-basis: 260px;
    transform: translateX(-100%);
    transition: transform 0.2s var(--ds-ease);
  }
  .sidebar.is-open {
    transform: translateX(0);
  }
  /* 抽屉头让开固定菜单按钮，logo 落在按钮右侧 */
  .sb-head {
    padding-left: 44px;
  }
}
</style>
