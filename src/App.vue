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
        @click="sidebarOpen = !sidebarOpen"
      >
        ☰
      </button>

      <aside
        class="sidebar"
        :class="{ 'is-open': sidebarOpen, 'is-collapsed': effectiveCollapsed }"
        aria-label="侧栏"
        data-testid="app-sidebar"
      >
        <div class="sb-head">
          <!-- 折叠态：只留 logo，点它直接展开（一步；图标是 button，不导航） -->
          <button
            v-if="effectiveCollapsed"
            class="sb-logo"
            type="button"
            aria-label="展开侧栏菜单"
            title="展开侧栏菜单"
            data-testid="sidebar-logo"
            @click="expandSidebar"
          >
            <img class="brand-img" :src="logoUrl" alt="" />
            <span
              v-if="totalUnread > 0"
              class="logo-dot"
              data-testid="sidebar-logo-dot"
              :data-count="totalUnread"
              :title="'共 ' + totalUnread + ' 条未读'"
            ></span>
          </button>
          <RouterLink v-else class="sb-brand" to="/" data-testid="sidebar-brand">
            <img class="brand-img" :src="logoUrl" alt="" />
            <span class="brand-txt">JUFE Algo</span>
          </RouterLink>

          <button
            v-if="!effectiveCollapsed"
            ref="collapseToggleEl"
            class="sb-toggle"
            type="button"
            aria-label="折叠侧栏"
            data-testid="sidebar-collapse"
            @click="collapseSidebar"
          >
            «
          </button>
        </div>

        <nav v-if="!effectiveCollapsed" class="nav" aria-label="主导航" data-testid="sidebar-nav">
          <!-- 菜单唯一来源：src/app/nav.ts（label/icon/route/role/badge）；这里只渲染，不写死页面 -->
          <div v-for="section in navSections" :key="section.key" class="nav-section">
            <button
              v-if="section.label"
              class="nav-group"
              type="button"
              :aria-expanded="isGroupOpen(section)"
              :data-testid="'nav-group-' + section.key"
              @click="toggleGroup(section)"
            >
              <span class="nav-group-label">{{ section.label }}</span>
              <span
                v-if="section.badge === 'total-unread' && totalBadge"
                class="nav-badge"
                data-testid="nav-total-badge"
                :title="'共 ' + totalUnread + ' 条未读'"
                >{{ totalBadge }}</span
              >
              <span class="nav-chev" :class="{ 'is-open': isGroupOpen(section) }" aria-hidden="true"
                >▾</span
              >
            </button>
            <div
              v-if="!section.label || isGroupOpen(section)"
              class="nav-items"
              :data-testid="'nav-items-' + section.key"
            >
              <RouterLink
                v-for="item in section.items"
                :key="item.key"
                class="nav-item"
                :to="item.route"
              >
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

        <div v-if="!effectiveCollapsed" class="sb-foot">
          <div class="sb-user" data-popover>
            <span class="avatar" aria-hidden="true">
              <img v-if="auth.user?.avatar_url" :src="auth.user.avatar_url" alt="" />
              <template v-else>{{ avatarInitial }}</template>
            </span>
            <span class="sb-user-name" :title="displayName">{{ displayName }}</span>
            <button
              class="sb-toggle acct-trigger"
              type="button"
              aria-label="账号菜单"
              aria-haspopup="menu"
              :aria-expanded="accountOpen"
              data-testid="account-trigger"
              @click="accountOpen = !accountOpen"
            >
              …
            </button>

            <div v-if="accountOpen" class="acct-menu" role="menu" data-testid="account-menu">
              <template v-if="auth.isLogin">
                <div class="acct-username" data-testid="account-username">
                  @{{ auth.user?.username }}
                </div>
                <RouterLink
                  class="acct-item"
                  role="menuitem"
                  to="/me/profile"
                  data-testid="account-profile"
                  @click="accountOpen = false"
                  >我的资料</RouterLink
                >
                <button
                  class="acct-item"
                  type="button"
                  role="menuitem"
                  data-testid="account-theme"
                  @click="cycleTheme"
                >
                  切换主题<span class="acct-extra">{{ themeLabel }}</span>
                </button>
                <button
                  class="acct-item"
                  type="button"
                  role="menuitem"
                  data-testid="account-logout"
                  @click="onLogout"
                >
                  退出登录
                </button>
              </template>
              <template v-else>
                <RouterLink
                  class="acct-item"
                  role="menuitem"
                  to="/login"
                  data-testid="account-login"
                  @click="accountOpen = false"
                  >登录</RouterLink
                >
                <button
                  class="acct-item"
                  type="button"
                  role="menuitem"
                  data-testid="account-theme"
                  @click="cycleTheme"
                >
                  切换主题<span class="acct-extra">{{ themeLabel }}</span>
                </button>
              </template>
            </div>
          </div>
        </div>
      </aside>

      <div
        v-if="sidebarOpen"
        class="sb-scrim"
        data-testid="sidebar-scrim"
        @click="sidebarOpen = false"
      ></div>

      <div ref="mainEl" class="main">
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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { useUnreadCounts } from "@/features/content"
import { useTaskBadge } from "@/features/task"
import { onTeamBadgeUpdated, useTeamBadge } from "@/features/team"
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
import { formatUnreadBadge, visibleNavSections, type NavBadgeKey, type NavSection } from "@/app/nav"
import Footer from "@/app/layout/Footer.vue"
import LoadingState from "@/shared/ui/states/LoadingState.vue"
import ToastNotification from "@/shared/ui/ToastNotification.vue"
import ErrorBoundary from "@/app/ErrorBoundary.vue"

const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const { count: taskBadge } = useTaskBadge()
const { total: teamBadge, refresh: refreshTeamBadge } = useTeamBadge()

/** public 静态资源用字符串绑定，避免被当作模块解析（vite/vitest 下更稳） */
const logoUrl = "/jufe-emblem.png"

/* ---------------- 壳状态（都不持久化） ---------------- */
/** ≤860 抽屉 */
const sidebarOpen = ref(false)
/** >860 侧栏折叠：只留 logo（折叠状态不持久化） */
const collapsed = ref(false)
/** 展开态「折叠侧栏」按钮：展开后把焦点放回这里，键盘用户不用从文档头重新 Tab */
const collapseToggleEl = ref<HTMLButtonElement | null>(null)
/** 底部账号菜单 */
const accountOpen = ref(false)
/** 内容区滚动容器：切路由时回到顶部（壳接管了原来的 window 滚动） */
const mainEl = ref<HTMLElement | null>(null)
/** 分组展开状态：默认全展开（nav.ts 的 defaultOpen） */
const openGroups = ref<Record<string, boolean>>({})

const narrowQuery =
  typeof window !== "undefined" && typeof window.matchMedia === "function"
    ? window.matchMedia("(max-width: 860px)")
    : null
const isNarrow = ref(narrowQuery?.matches ?? false)
/** 窄屏由抽屉接管，桌面折叠态不生效（避免抽屉只剩一个 logo） */
const effectiveCollapsed = computed(() => collapsed.value && !isNarrow.value)

const collapseSidebar = (): void => {
  collapsed.value = true
}
const expandSidebar = (): void => {
  collapsed.value = false
  // 折叠态 logo 与展开态按钮是不同节点：展开后主动把焦点放到「折叠侧栏」，
  // 否则键盘用户的下一个 Tab 会从文档头开始。
  void nextTick(() => {
    collapseToggleEl.value?.focus()
  })
}

const onNarrowChange = (): void => {
  isNarrow.value = narrowQuery?.matches ?? false
}

const isGroupOpen = (section: NavSection): boolean =>
  openGroups.value[section.key] ?? section.defaultOpen !== false
const toggleGroup = (section: NavSection): void => {
  openGroups.value = { ...openGroups.value, [section.key]: !isGroupOpen(section) }
}

/* 抽屉 / 菜单的关闭时机：点外部、Esc、切路由 */
const onPointerDown = (event: Event): void => {
  const target = event.target as HTMLElement | null
  if (target?.closest("[data-popover]")) return
  accountOpen.value = false
}
const onKeydown = (event: KeyboardEvent): void => {
  if (event.key !== "Escape") return
  if (sidebarOpen.value) sidebarOpen.value = false
  else if (accountOpen.value) accountOpen.value = false
}
watch(
  () => route.fullPath,
  () => {
    sidebarOpen.value = false
    accountOpen.value = false
    if (typeof mainEl.value?.scrollTo === "function") mainEl.value.scrollTo({ top: 0 })
  },
)

/* ---------------- 团队红点：登录态变化 / 团队写操作事件后重拉；教师恒 0（composable 内部处理） ---------------- */
let offTeamBadge: (() => void) | null = null
onMounted(() => {
  offTeamBadge = onTeamBadgeUpdated(() => {
    void refreshTeamBadge()
  })
  document.addEventListener("mousedown", onPointerDown)
  document.addEventListener("keydown", onKeydown)
  narrowQuery?.addEventListener?.("change", onNarrowChange)
})
onBeforeUnmount(() => {
  offTeamBadge?.()
  offTeamBadge = null
  document.removeEventListener("mousedown", onPointerDown)
  document.removeEventListener("keydown", onKeydown)
  narrowQuery?.removeEventListener?.("change", onNarrowChange)
})
watch(
  () => [auth.isLogin, auth.user?.id] as const,
  () => {
    void refreshTeamBadge()
  },
  { immediate: true },
)

/** 侧栏菜单（唯一来源 nav.ts）：角色过滤只影响显示，权限仍由守卫与后端二次校验 */
const navSections = computed(() =>
  visibleNavSections({
    isLogin: auth.isLogin,
    isTeacher: auth.isTeacher,
    isStaff: auth.isStaff,
    isAdmin: auth.isAdmin,
  }),
)

/* ---------------- 内容红点（W5-10）：未登录不轮询 ---------------- */
const unread = useUnreadCounts({ autoStart: false })
const messagesBadge = computed(() => formatUnreadBadge(unread.messages.value))
const broadcastsBadge = computed(() => formatUnreadBadge(unread.broadcasts.value))
const totalBadge = computed(() => formatUnreadBadge(unread.total.value))
const totalUnread = computed(() => unread.total.value)

/* 菜单徽标：nav.ts 只声明挂哪个入口，数字与 title 在这里统一取 */
const BADGE_TESTIDS: Record<NavBadgeKey, string> = {
  task: "task-badge",
  team: "team-badge",
  messages: "nav-messages-badge",
  broadcasts: "nav-broadcasts-badge",
}
const badgeText = (key: NavBadgeKey): string => {
  switch (key) {
    case "task":
      return formatUnreadBadge(taskBadge.value)
    case "team":
      return formatUnreadBadge(teamBadge.value)
    case "messages":
      return messagesBadge.value
    case "broadcasts":
      return broadcastsBadge.value
  }
}
const badgeTestId = (key: NavBadgeKey): string => BADGE_TESTIDS[key]
const badgeTitle = (key: NavBadgeKey): string => {
  switch (key) {
    case "task":
      return taskBadge.value + " 个待办任务"
    case "team":
      return teamBadge.value + " 条团队待办"
    case "messages":
      return unread.messages.value + " 条未读私信"
    case "broadcasts":
      return unread.broadcasts.value + " 条未读群发"
  }
}

// 只在登录态启动轮询：登录页 / 未登录不发未读请求，退出即停
watch(
  () => auth.isLogin,
  (loggedIn) => {
    if (loggedIn) unread.start()
    else unread.stop()
  },
  { immediate: true },
)

/* ---------------- 底部账号区 ---------------- */
const displayName = computed(
  () => auth.user?.name?.trim() || auth.user?.username?.trim() || "未登录",
)
const avatarInitial = computed(() => displayName.value.slice(0, 1))

const onLogout = async (): Promise<void> => {
  accountOpen.value = false
  await auth.logout()
  await router.replace("/login")
}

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
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: var(--bg);
  color: var(--ink);
  font-family: var(--font);
}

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
  transition:
    width 0.16s ease,
    flex-basis 0.16s ease;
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
.brand-txt {
  font-size: 15px;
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
}
.sb-logo:hover {
  background: var(--card-2);
}
.logo-dot {
  position: absolute;
  /* 热区是整条 rail，红点仍贴在 30px logo 图标的右上角 */
  top: 6px;
  left: calc(50% + 11px);
  width: 10px;
  height: 10px;
  border-radius: var(--r-pill);
  background: var(--bad);
  border: 2px solid var(--bg-2);
}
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
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}
.hamb:hover {
  background: var(--card-2);
  color: var(--ink);
}
.sb-toggle {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  flex: none;
  padding: 0;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink-3);
  font-size: 14px;
  line-height: 1;
  cursor: pointer;
}
.sb-toggle:hover {
  background: var(--card-2);
  color: var(--ink);
}
.hamb:focus-visible,
.sb-toggle:focus-visible,
.sb-logo:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}

/* ---------------- 导航分组 ---------------- */
.nav {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 auto;
  min-height: 0;
  /* 抽屉/桌面高度不足时导航区自己滚动：底部账号区保持固定，不被导航项压住。 */
  overflow-y: auto;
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
  height: 34px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink-3);
  font-family: var(--font);
  font-size: 11px;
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
  font-size: 10px;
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
  min-height: 38px;
  padding: 0 12px;
  border-radius: var(--r-ctl);
  color: var(--ink-2);
  text-decoration: none;
  font-size: 13px;
  font-weight: var(--fw-medium);
}
.nav-item:hover {
  background: var(--card-2);
  color: var(--ink);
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
  min-width: 18px;
  height: 18px;
  padding: 0 4px;
  border-radius: var(--r-pill);
  background: var(--bad);
  color: var(--primary-ink);
  font-size: 10px;
  font-weight: var(--fw-bold);
  line-height: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

/* ---------------- 底部账号区 ---------------- */
.sb-foot {
  flex: none;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid var(--line-soft);
}
.sb-user {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 8px;
  border-radius: var(--r-ctl);
}
.sb-user-name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  font-weight: var(--fw-medium);
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.acct-trigger {
  margin-left: auto;
}
.acct-username {
  padding: 6px 10px 4px;
  font-size: 12px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.acct-menu {
  position: absolute;
  bottom: calc(100% + 8px);
  left: 0;
  right: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--line);
  border-radius: var(--r-ctl);
  background: var(--card);
  box-shadow: var(--shadow);
}
.acct-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  width: 100%;
  min-height: 34px;
  padding: 0 8px;
  border: 0;
  border-radius: var(--r-ctl);
  background: transparent;
  color: var(--ink-2);
  font-family: var(--font);
  font-size: 13px;
  font-weight: var(--fw-body);
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}
.acct-item:hover {
  background: var(--card-2);
  color: var(--ink);
}
.acct-item:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
}
.acct-extra {
  flex: none;
  color: var(--ink-3);
  font-size: 12px;
}

/* ---------------- 内容区：独立滚动，最大 1200 居中 ---------------- */
.main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
}
.content {
  flex: 1 0 auto;
  width: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 24px var(--pad-page);
}
.boot {
  max-width: 720px;
}

/* ---------------- 抽屉（≤860）：遮罩 + 侧滑 ---------------- */
.sb-scrim {
  display: none;
}
@media (max-width: 860px) {
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    z-index: 60;
    width: 260px;
    flex-basis: 260px;
    transform: translateX(-100%);
    transition: transform 0.2s ease;
  }
  .sidebar.is-open {
    transform: translateX(0);
  }
  .hamb {
    position: fixed;
    top: 16px;
    left: 12px;
    z-index: 80;
    display: grid;
    box-shadow: var(--shadow);
  }
  /* 抽屉头让开固定菜单按钮，logo 落在按钮右侧 */
  .sb-head {
    padding-left: 44px;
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
</style>
