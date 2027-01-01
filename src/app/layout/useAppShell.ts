import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute, useRouter } from "vue-router"
import { useAuthStore } from "@/shared/stores/auth"
import { useTaskBadge } from "@/features/task/badge"
import { onTeamBadgeUpdated } from "@/features/team/badge"
import { useTeamBadge } from "@/features/team/useTeamBadge"
import { formatUnreadBadge, visibleNavSections, type NavBadgeKey, type NavSection } from "@/app/nav"
import { pageCacheSessionKey } from "@/app/routePageCache"

/** 应用壳状态：侧栏抽屉/折叠、导航分组、账号菜单、待办徽标与内容区滚动复位。 */
export function useAppShell() {
  const route = useRoute()
  const router = useRouter()
  const auth = useAuthStore()
  const { count: taskBadge } = useTaskBadge()
  const { total: teamBadge, refresh: refreshTeamBadge } = useTeamBadge()

  /**
   * 只缓存高频只读页（白名单见 routePageCache）；会话 key 同时作为 KeepAlive 的 key，
   * 退出/换号/角色变化时重建缓存，旧实例随之销毁。
   */
  const cacheSessionKey = computed(() => pageCacheSessionKey(auth.user))

  /* ---------------- 壳状态（都不持久化） ---------------- */
  /** ≤860 抽屉 */
  const sidebarOpen = ref(false)
  /** >860 侧栏折叠：只留 logo（折叠状态不持久化） */
  const collapsed = ref(false)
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
  }
  const toggleSidebar = (): void => {
    sidebarOpen.value = !sidebarOpen.value
  }
  const closeSidebar = (): void => {
    sidebarOpen.value = false
  }
  const toggleAccount = (): void => {
    accountOpen.value = !accountOpen.value
  }
  const closeAccount = (): void => {
    accountOpen.value = false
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

  /* 菜单徽标：nav.ts 只声明挂哪个入口，数字与 title 在这里统一取 */
  const BADGE_TESTIDS: Record<NavBadgeKey, string> = {
    task: "task-badge",
    team: "team-badge",
  }
  const badgeText = (key: NavBadgeKey): string => {
    switch (key) {
      case "task":
        return formatUnreadBadge(taskBadge.value)
      case "team":
        return formatUnreadBadge(teamBadge.value)
    }
  }
  const badgeTestId = (key: NavBadgeKey): string => BADGE_TESTIDS[key]
  const badgeTitle = (key: NavBadgeKey): string => {
    switch (key) {
      case "task":
        return taskBadge.value + " 个待办任务"
      case "team":
        return teamBadge.value + " 条团队待办"
    }
  }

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

  return {
    cacheSessionKey,
    sidebarOpen,
    collapsed,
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
  }
}
