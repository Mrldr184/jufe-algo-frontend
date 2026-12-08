<template>
  <ErrorBoundary>
    <div class="app-shell">
      <aside class="sidebar" :class="{ 'is-open': sidebarOpen }">
        <div class="brand">
          <AuthBrand />
        </div>
        <nav class="nav" aria-label="主导航">
          <RouterLink class="nav-item" to="/">主页</RouterLink>
        </nav>
        <div class="sidebar-foot">
          <button class="theme-toggle" type="button" @click="cycleTheme">
            {{ themeLabel }}
          </button>
        </div>
      </aside>

      <div class="main">
        <header class="topbar">
          <button
            class="menu-btn"
            type="button"
            aria-label="切换菜单"
            @click="sidebarOpen = !sidebarOpen"
          >
            ☰
          </button>
          <div class="topbar-title">
            <div class="t">{{ route.meta.title || "JUFE Algo" }}</div>
            <div v-if="route.meta.subtitle" class="s">{{ route.meta.subtitle }}</div>
          </div>
        </header>

        <main class="content">
          <div v-if="auth.loading && !auth.initialized" class="boot">
            <LoadingState title="正在恢复会话" subtitle="" :height="160" />
          </div>
          <RouterView v-else />
        </main>

        <Footer />
      </div>

      <ToastNotification />
    </div>
  </ErrorBoundary>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { RouterLink, RouterView, useRoute } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import {
  applyTheme,
  readStoredThemeChoice,
  resolveTheme,
  systemPrefersDark,
  watchSystemTheme,
  writeStoredThemeChoice,
  THEME_CHOICES,
  type ThemeChoice,
} from "@/shared/utils/theme"
import AuthBrand from "@/features/auth/components/AuthBrand.vue"
import Footer from "@/app/layout/Footer.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ToastNotification from "@/shared/ui/ToastNotification.vue"
import ErrorBoundary from "@/app/ErrorBoundary.vue"

const route = useRoute()
const auth = useAuthStore()
const sidebarOpen = ref(false)

/* ---------------- 主题（F04）：四档选择 + 三主题应用 ---------------- */
const choice = ref<ThemeChoice>(
  readStoredThemeChoice(typeof localStorage === "undefined" ? null : localStorage),
)

const themeLabel = computed(
  () => THEME_CHOICES.find((item) => item.key === choice.value)?.label ?? "系统",
)

const syncTheme = (): void => {
  const resolved = resolveTheme(choice.value, systemPrefersDark())
  applyTheme(resolved)
}

const cycleTheme = (): void => {
  const index = THEME_CHOICES.findIndex((item) => item.key === choice.value)
  const next = THEME_CHOICES[(index + 1) % THEME_CHOICES.length]
  if (!next) return
  choice.value = next.key
  writeStoredThemeChoice(next.key)
  syncTheme()
}

let unwatchSystem: (() => void) | null = null
onMounted(() => {
  syncTheme()
  unwatchSystem = watchSystemTheme(() => {
    if (choice.value === "system") syncTheme()
  })
})
onBeforeUnmount(() => {
  unwatchSystem?.()
  unwatchSystem = null
})
watch(choice, syncTheme)
</script>

<style scoped>
.app-shell {
  display: flex;
  min-height: 100vh;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
}
.sidebar {
  width: 220px;
  flex: 0 0 220px;
  border-right: 1px solid var(--line);
  background: var(--card);
  padding: 16px 12px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.brand {
  padding: 4px 8px;
}
.nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.nav-item {
  padding: 8px 10px;
  border-radius: var(--r-ctl);
  color: var(--ink-2);
  text-decoration: none;
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.nav-item.router-link-active {
  background: var(--card-2);
  color: var(--primary);
}
.sidebar-foot {
  margin-top: auto;
}
.theme-toggle {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  font-family: var(--font);
  font-size: 12px;
  cursor: pointer;
}
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.topbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 20px;
  border-bottom: 1px solid var(--line);
  background: var(--card);
}
.menu-btn {
  display: none;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  color: var(--ink-2);
  padding: 4px 10px;
  cursor: pointer;
}
.topbar-title .t {
  font-size: 15px;
  font-weight: var(--fw-bold);
  color: var(--ink);
}
.topbar-title .s {
  font-size: 12px;
  color: var(--ink-3);
}
.content {
  flex: 1;
  padding: 20px;
}
.boot {
  max-width: 720px;
}
@media (max-width: 860px) {
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 40;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }
  .sidebar.is-open {
    transform: translateX(0);
  }
  .menu-btn {
    display: inline-flex;
  }
}
</style>
