<template>
  <ErrorBoundary>
    <div class="app-shell">
      <!-- ≤860：侧栏变抽屉，菜单按钮常驻（抽屉打开时位于 logo 左侧） -->
      <button
        class="hamb"
        type="button"
        :aria-label="sidebarOpen ? '关闭导航' : '打开导航'"
        :aria-expanded="sidebarOpen"
        data-testid="sidebar-hamburger"
        @click="toggleSidebar"
      >
        <component
          :is="sidebarOpen ? X : Menu"
          :size="18"
          :stroke-width="1.75"
          aria-hidden="true"
        />
      </button>

      <AppSidebar
        :open="sidebarOpen"
        :collapsed="effectiveCollapsed"
        :account-open="accountOpen"
        :nav-sections="navSections"
        :is-group-open="isGroupOpen"
        :toggle-group="toggleGroup"
        :badge-text="badgeText"
        :badge-test-id="badgeTestId"
        :badge-title="badgeTitle"
        :display-name="displayName"
        :avatar-initial="avatarInitial"
        :theme-label="themeLabel"
        @expand="expandSidebar"
        @collapse="collapseSidebar"
        @toggle-account="toggleAccount"
        @close-account="closeAccount"
        @cycle-theme="cycleTheme"
        @logout="onLogout"
      />

      <div
        v-if="sidebarOpen"
        class="sb-scrim"
        data-testid="sidebar-scrim"
        @click="closeSidebar"
      ></div>

      <div ref="mainEl" class="main">
        <main class="content">
          <div v-if="auth.loading && !auth.initialized" class="boot">
            <LoadingState title="正在恢复会话" subtitle="" :height="160" />
          </div>
          <!--
            只有白名单页面进 KeepAlive；其余页面渲染在 KeepAlive 外。
            会话 key 变化（登录/退出/换号/角色变化）只重建 KeepAlive 缓存，
            不会把正在填写的登录表单或其它非缓存页卸载重挂。
          -->
          <RouterView v-else v-slot="{ Component, route: viewRoute }">
            <KeepAlive
              :key="cacheSessionKey"
              :include="CACHED_PAGE_COMPONENT_NAMES"
              :max="PAGE_CACHE_MAX"
            >
              <component
                v-if="isCachedPageRoute(viewRoute.name)"
                :is="Component"
                :key="cachedPageKey(viewRoute.name, cacheSessionKey)"
              />
            </KeepAlive>
            <component v-if="!isCachedPageRoute(viewRoute.name)" :is="Component" />
          </RouterView>
        </main>

        <Footer />
      </div>

      <ToastNotification />
    </div>
  </ErrorBoundary>
</template>

<script setup lang="ts">
import { KeepAlive } from "vue"
import { RouterView } from "vue-router"
import { Menu, X } from "@lucide/vue"
import { useAuthStore } from "@/shared/stores/auth"
import {
  CACHED_PAGE_COMPONENT_NAMES,
  PAGE_CACHE_MAX,
  cachedPageKey,
  isCachedPageRoute,
} from "@/app/routePageCache"
import AppSidebar from "@/app/layout/AppSidebar.vue"
import { useAppShell } from "@/app/layout/useAppShell"
import { useAppTheme } from "@/app/layout/useAppTheme"
import Footer from "@/app/layout/Footer.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ToastNotification from "@/shared/ui/ToastNotification.vue"
import ErrorBoundary from "@/app/ErrorBoundary.vue"

const auth = useAuthStore()
const {
  cacheSessionKey,
  sidebarOpen,
  effectiveCollapsed,
  accountOpen,
  mainEl,
  collapseSidebar,
  expandSidebar,
  toggleSidebar,
  closeSidebar,
  toggleAccount,
  closeAccount,
  isGroupOpen,
  toggleGroup,
  navSections,
  badgeText,
  badgeTestId,
  badgeTitle,
  displayName,
  avatarInitial,
  onLogout,
} = useAppShell()
const { themeLabel, cycleTheme } = useAppTheme()
</script>

<style scoped>
.app-shell {
  display: flex;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
}

/* ---------------- 移动端菜单按钮 ---------------- */
.hamb {
  display: none;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  cursor: pointer;
  transition:
    background-color 80ms ease,
    color 80ms ease;
}
.hamb:hover {
  background: var(--card-2);
  color: var(--ink);
}
.hamb:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

/* ---------------- 内容区：独立滚动，最大 1200 居中 ---------------- */
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  scrollbar-gutter: stable;
}
.content {
  flex: 1 0 auto;
  width: 100%;
  max-width: var(--w-page-wide);
  margin: 0 auto;
  padding: 24px var(--pad-page);
}
.boot {
  max-width: var(--w-page-narrow);
}

/* ---------------- 抽屉（≤860）：遮罩 + 侧滑 ---------------- */
.sb-scrim {
  display: none;
  animation: sb-scrim-in 160ms var(--ds-ease);
}
@media (max-width: 860px) {
  .hamb {
    position: fixed;
    top: 16px;
    left: 12px;
    z-index: 80;
    display: grid;
    box-shadow: var(--shadow);
  }
  /* 内容区顶部让出固定菜单按钮的位置（32 + 24） */
  .content {
    padding-top: 56px;
  }
  .sb-scrim {
    display: block;
    position: fixed;
    inset: 0;
    z-index: 50;
    background: var(--scrim);
  }
}
@keyframes sb-scrim-in {
  from {
    opacity: 0;
  }
}
</style>
