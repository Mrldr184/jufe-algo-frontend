<template>
  <div
    class="app-shell"
    :class="{
      'is-collapsed': collapsed,
      'is-nav-open': navOpen,
      'is-public': isPublicPage,
    }"
  >
    <!-- 公告条：通栏置顶 40px，内容居中；无公告时整条隐藏（--ann 置 0） -->
    <div v-if="announcement" class="annbar">
      <div class="annbar-in">
        <span class="badge ac">公告</span>
        <span class="ann-msg" :title="announcement.title">{{ announcement.title }}</span>
        <span class="ann-date num">{{ formatAnnDate(announcement.createdAt) }}</span>
        <router-link class="link" to="/bulletin">查看公告 →</router-link>
      </div>
    </div>

    <template v-if="!isPublicPage">
      <!-- 侧栏：公告条下方，256 / 折叠 72；≤860 变抽屉 -->
      <aside class="sidebar" aria-label="主导航">
        <div class="sb-head">
          <img class="brand-mark" src="/jufe-emblem.png" alt="" aria-hidden="true" />
          <div class="sb-brand">
            <div class="brand-txt">JUFE Algo</div>
          </div>
          <AppButton
            size="icon"
            variant="ghost"
            class="sb-toggle"
            aria-label="折叠 / 展开侧栏"
            @click="toggleCollapse"
          >
            <svg
              class="ico"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.7"
              stroke-linecap="round"
              stroke-linejoin="round"
            >
              <rect x="3" y="4" width="18" height="16" rx="2" />
              <path d="M9 4v16" />
            </svg>
          </AppButton>
        </div>

        <!-- 品牌下方空间位（R16）：学生=当前团队（未加入显示「未分组」）→ 团队详情/列表；
             教师 / 助教 / 管理员=「全组」→ 全组状态 -->
        <router-link
          v-if="isStaff"
          to="/coach/overview"
          class="space-row"
          :class="{ on: route.path.startsWith('/coach/overview') }"
        >
          <font-awesome-icon icon="fa-solid fa-people-group" class="ico" aria-hidden="true" />
          <span class="sp-txt"><b>全组</b></span>
        </router-link>
        <router-link
          v-else
          :to="teamSpaceTo"
          class="space-row"
          :class="{ on: route.path.startsWith('/teams') }"
        >
          <font-awesome-icon icon="fa-solid fa-people-group" class="ico" aria-hidden="true" />
          <span class="sp-txt"
            ><b>{{ teamSpaceName }}</b></span
          >
          <svg
            class="sp-chev"
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M6 3.5 10.5 8 6 12.5" />
          </svg>
        </router-link>

        <nav class="sb-nav">
          <template v-for="group in navGroups" :key="group.label">
            <template v-if="group.items.length > 0">
              <div class="group-label">{{ group.label }}</div>
              <router-link
                v-for="item in group.items"
                :key="item.to"
                :to="item.to"
                class="nav-item"
                :class="{ on: isNavActive(item) }"
              >
                <font-awesome-icon :icon="item.icon" class="ico" aria-hidden="true" />
                <span>{{ item.label }}</span>
                <span v-if="item.badge" class="nav-badge">{{
                  item.badge > 99 ? "99+" : item.badge
                }}</span>
              </router-link>
            </template>
          </template>
        </nav>

        <div class="sb-foot">
          <div class="theme-row">
            <span>主题</span>
            <div class="theme-seg" role="group" aria-label="主题切换">
              <button
                v-for="opt in THEME_CHOICES"
                :key="opt.key"
                type="button"
                class="theme-opt"
                :class="{ on: themeChoice === opt.key }"
                @click="chooseTheme(opt.key)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
          <button type="button" class="sb-user" title="退出登录" @click="handleLogout">
            <span class="avatar">
              <img v-if="avatarUrl" :src="avatarUrl" alt="" />
              <template v-else>{{ userInitial }}</template>
            </span>
            <div>
              <div class="nm">{{ displayName }}</div>
              <div class="role">{{ roleName }}</div>
            </div>
          </button>
        </div>
      </aside>

      <div class="scrim" aria-hidden="true" @click="closeDrawer"></div>
    </template>

    <div class="content">
      <!-- 顶栏 64px：标题 + 副标题 + 去刷题 + 头像（没有搜索框） -->
      <header v-if="!isPublicPage" class="topbar">
        <div class="topbar-in">
          <AppButton
            size="icon"
            variant="ghost"
            class="hamb"
            aria-label="打开抽屉导航"
            @click="navOpen = !navOpen"
          >
            <font-awesome-icon icon="fa-solid fa-bars" aria-hidden="true" />
          </AppButton>
          <div class="top-tt">
            <div class="top-title">{{ pageTitle }}</div>
            <div class="top-sub">{{ pageSubtitle }}</div>
          </div>
          <div class="top-right">
            <div class="menu-wrap">
              <AppButton
                size="sm"
                aria-haspopup="true"
                :aria-expanded="goMenuOpen"
                @click.stop="goMenuOpen = !goMenuOpen"
              >
                去刷题
                <font-awesome-icon icon="fa-solid fa-chevron-down" aria-hidden="true" />
              </AppButton>
              <div v-if="goMenuOpen" class="menu">
                <a
                  v-for="oj in practiceLinks"
                  :key="oj.platform"
                  class="menu-i"
                  :href="oj.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  @click="goMenuOpen = false"
                >
                  <span class="qi" :data-platform="oj.platform">{{ oj.mark }}</span>
                  <span>{{ getPlatformLabel(oj.platform) }}</span>
                </a>
              </div>
            </div>
            <span class="avatar" :title="displayName">
              <img v-if="avatarUrl" :src="avatarUrl" alt="" />
              <template v-else>{{ userInitial }}</template>
            </span>
          </div>
        </div>
      </header>

      <main class="main">
        <router-view v-slot="{ Component }">
          <template v-if="isKeepAliveRoute">
            <KeepAlive :include="keepAliveViews" :max="6">
              <component :is="Component" />
            </KeepAlive>
          </template>
          <transition v-else name="fade" mode="out-in">
            <component :is="Component" />
          </transition>
        </router-view>
      </main>
    </div>

    <ToastNotification />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { useRoute } from "vue-router"
import { useUserStore } from "@/stores/user"
import API, { type BulletinInfo } from "@/utils/api"
import ToastNotification from "@/components/ToastNotification.vue"
import AppButton from "@/components/ui/AppButton.vue"
import { getPlatformLabel } from "@/utils/platform"
import { roleLabel } from "@/utils/role"
import { onTeamUpdated } from "@/utils/team"
import { onTaskUpdated } from "@/utils/task"
import { onCultureUpdated } from "@/utils/culture"
import { onAdminTodoUpdated, sumAdminTodo } from "@/utils/admin"
import {
  applyTheme,
  readStoredThemeChoice,
  THEME_CHOICES,
  watchSystemTheme,
  writeStoredThemeChoice,
  type ThemeChoice,
} from "@/utils/theme"

const route = useRoute()
const userStore = useUserStore()

/** PR7：KeepAlive 白名单（组件名必须与各 view 的 defineOptions({ name }) 一致） */
const keepAliveViews = ["Home", "Contest", "Training", "Rank", "CoachOverview"]
const isKeepAliveRoute = computed(() => keepAliveViews.includes(String(route.name || "")))

const isLogin = computed(() => userStore.isLogin)
/** 全组状态入口：教师 / 助教 / 管理员（学生看不到，R16） */
const isStaff = computed(() => userStore.isAdmin || userStore.isCoach || userStore.isTeacher)

const info = computed(() => userStore.info)
const displayName = computed(() => info.value?.name || info.value?.username || "未登录")
const avatarUrl = computed(() => info.value?.avatar || "")
const userInitial = computed(() => displayName.value.slice(0, 1))
const roleName = computed(() => roleLabel(userStore.roleId))

/* ---------------- 团队空间位 + 侧栏团队红点（R16 / R15） ---------------- */
const teamSpace = ref<{ id: number; name: string } | null>(null)
const teamBadge = ref(0)
const teamSpaceName = computed(() => teamSpace.value?.name || "未分组")
const teamSpaceTo = computed(() => (teamSpace.value ? "/teams/" + teamSpace.value.id : "/teams"))

/**
 * 拉取「我的团队」与团队红点：学生空间位展示当前团队，侧栏「团队」显示
 * 组长待审批数 / 学生申请结果未读数。团队页写操作成功后广播 TEAM_UPDATED_EVENT 触发刷新。
 */
const refreshTeamState = async () => {
  if (!isLogin.value || isPublicPage.value) {
    teamSpace.value = null
    teamBadge.value = 0
    return
  }
  const [myResponse, badgeResponse] = await Promise.all([API.user.team.my(), API.user.team.badge()])
  if (myResponse.success) {
    const team = myResponse.data.team
    teamSpace.value = team && Number(team.id) > 0 ? { id: team.id, name: team.name } : null
  }
  if (badgeResponse.success) {
    const count = Math.floor(Number(badgeResponse.data.count))
    teamBadge.value = Number.isFinite(count) && count > 0 ? count : 0
  }
}

let stopTeamUpdatedListener: (() => void) | null = null

/* ---------------- 侧栏任务红点（R15：别人布置且未完成的任务数） ---------------- */
const taskBadge = ref(0)
let stopTaskUpdatedListener: (() => void) | null = null

/* ---------------- 侧栏文化红点（R15：待审内容数，仅教师/助教/管理员） ---------------- */
const cultureBadge = ref(0)
let stopCultureUpdatedListener: (() => void) | null = null

const refreshCultureState = async () => {
  if (!isLogin.value || isPublicPage.value) {
    cultureBadge.value = 0
    return
  }
  // 学生没有审核权限，后端 badge 会 403；直接跳过，避免控制台无意义错误
  if (!userStore.isAdmin && !userStore.isCoach && !userStore.isTeacher) {
    cultureBadge.value = 0
    return
  }
  const response = await API.core.culture.badge()
  if (response.success) {
    const count = Math.floor(Number(response.data.count))
    cultureBadge.value = Number.isFinite(count) && count > 0 ? count : 0
  }
}

/* ---------------- 侧栏后台红点（F6：文化待审 + 失败导入批次，仅管理员） ---------------- */
const adminBadge = ref(0)
let stopAdminTodoListener: (() => void) | null = null

const refreshAdminState = async () => {
  if (!isLogin.value || isPublicPage.value || !userStore.isAdmin) {
    adminBadge.value = 0
    return
  }
  const [cultureResponse, rosterResponse] = await Promise.all([
    API.core.culture.badge(),
    API.admin.roster.batches({ status: "failed", page: 1, pageSize: 1 }),
  ])
  const culturePending = cultureResponse.success ? Number(cultureResponse.data.count) || 0 : 0
  const failedBatches = rosterResponse.success ? Number(rosterResponse.data.total) || 0 : 0
  adminBadge.value = sumAdminTodo(culturePending, failedBatches)
}

const refreshTaskState = async () => {
  if (!isLogin.value || isPublicPage.value) {
    taskBadge.value = 0
    return
  }
  const response = await API.core.task.badge()
  if (response.success) {
    const count = Math.floor(Number(response.data.count))
    taskBadge.value = Number.isFinite(count) && count > 0 ? count : 0
  }
}

/** 登录 / 注册页不渲染壳（demo body.no-shell） */
const isPublicPage = computed(() => route.meta.public === true)
const pageTitle = computed(() => String(route.meta.title || "JUFE Algo"))
const pageSubtitle = computed(() => String(route.meta.subtitle || ""))

/* ---------------- 公告条 ---------------- */
const announcement = ref<BulletinInfo | null>(null)

const formatAnnDate = (createdAt: number): string => {
  const seconds = Number(createdAt || 0)
  if (!seconds) return ""
  const date = new Date(seconds * 1000)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return month + "-" + day
}

const loadAnnouncement = async () => {
  if (!isLogin.value || isPublicPage.value) {
    announcement.value = null
    return
  }
  const response = await API.core.bulletin.list(1, 1)
  announcement.value = response.success ? (response.data.data[0] ?? null) : null
}

/** 公告条高度同步给固定定位的侧栏 / 顶栏；没有公告时为 0 */
const syncAnnbarHeight = () => {
  document.documentElement.style.setProperty("--ann", announcement.value ? "40px" : "0px")
}

watch(announcement, syncAnnbarHeight, { immediate: true })
watch([isLogin, isPublicPage], () => {
  void loadAnnouncement()
  void refreshTeamState()
  void refreshTaskState()
  void refreshCultureState()
  void refreshAdminState()
})

/* ---------------- 主题切换（四档） ---------------- */
const themeChoice = ref<ThemeChoice>(readStoredThemeChoice())
let stopSystemWatch: (() => void) | null = null

const stopSystemThemeWatch = () => {
  if (stopSystemWatch) {
    stopSystemWatch()
    stopSystemWatch = null
  }
}

const applyCurrentTheme = () => {
  applyTheme(themeChoice.value)
}

const chooseTheme = (choice: ThemeChoice) => {
  themeChoice.value = choice
  writeStoredThemeChoice(choice)
  applyCurrentTheme()
  stopSystemThemeWatch()
  if (choice === "system") {
    stopSystemWatch = watchSystemTheme(() => applyCurrentTheme())
  }
}

/* ---------------- 侧栏折叠 / 抽屉 ---------------- */
const collapsed = ref(false)
const navOpen = ref(false)

const isMobileViewport = () => window.matchMedia("(max-width: 860px)").matches

const toggleCollapse = () => {
  // ≤860 时折叠按钮不生效：抽屉由顶栏汉堡控制
  if (isMobileViewport()) return
  collapsed.value = !collapsed.value
}

const closeDrawer = () => {
  navOpen.value = false
}

/* ---------------- 顶栏「去刷题」菜单 ---------------- */
const goMenuOpen = ref(false)

interface PracticeLink {
  platform: string
  url: string
  mark: string
}

/** 去刷题：直接去对应 OJ 的题库 / 首页（不伪造绑定数据） */
const practiceLinks: PracticeLink[] = [
  { platform: "AtCoder", url: "https://atcoder.jp/", mark: "A" },
  { platform: "LuoGu", url: "https://www.luogu.com.cn/", mark: "洛" },
  { platform: "NowCoder", url: "https://ac.nowcoder.com/", mark: "N" },
  { platform: "CodeForces", url: "https://codeforces.com/problemset", mark: "CF" },
  { platform: "LeetCode", url: "https://leetcode.cn/problemset/", mark: "扣" },
  { platform: "QOJ", url: "https://qoj.ac/", mark: "Q" },
]

/* ---------------- 侧栏导航分组 ---------------- */
interface NavItem {
  label: string
  to: string
  icon: string
  exact?: boolean
  /** 侧栏红点数字（团队：组长待审批 / 学生结果未读） */
  badge?: number
}

interface NavGroup {
  label: string
  items: NavItem[]
}

const navGroups = computed<NavGroup[]>(() => {
  const groups: NavGroup[] = [
    {
      label: "浏览",
      items: [
        { label: "主页", to: "/", icon: "fa-solid fa-house", exact: true },
        { label: "训练", to: "/training", icon: "fa-solid fa-chart-line" },
        { label: "比赛", to: "/contest", icon: "fa-solid fa-flag" },
        { label: "题目", to: "/problem", icon: "fa-solid fa-list" },
        { label: "收藏", to: "/star", icon: "fa-solid fa-star" },
      ],
    },
    {
      label: "全站",
      items: [
        { label: "排行榜", to: "/rank", icon: "fa-solid fa-trophy" },
        {
          label: "团队",
          to: "/teams",
          icon: "fa-solid fa-people-group",
          badge: teamBadge.value,
        },
        {
          label: "文化",
          to: "/culture",
          icon: "fa-solid fa-book-open",
          badge: cultureBadge.value,
        },
        { label: "数据统计", to: "/statistics", icon: "fa-solid fa-magnifying-glass-chart" },
        { label: "动态", to: "/allActivities", icon: "fa-solid fa-newspaper" },
        { label: "消息", to: "/bulletin", icon: "fa-solid fa-envelope" },
      ],
    },
    {
      label: "我的",
      items: [
        {
          label: "任务",
          to: "/tasks",
          icon: "fa-solid fa-clipboard-list",
          badge: taskBadge.value,
        },
        { label: "我的资料", to: "/changeProfile", icon: "fa-solid fa-user" },
        { label: "我的收藏", to: "/favorites", icon: "fa-solid fa-star" },
      ],
    },
  ]

  // 管理组：后台管理仅管理员可见（教师 / 助教不进后台，R16）
  if (userStore.isAdmin) {
    groups.push({
      label: "管理",
      items: [
        {
          label: "后台管理",
          to: "/dashboard",
          icon: "fa-solid fa-gauge-high",
          badge: adminBadge.value,
        },
      ],
    })
  }

  return groups
})

const isNavActive = (item: NavItem): boolean => {
  if (item.exact) return route.path === item.to
  return route.path === item.to || route.path.startsWith(item.to + "/")
}

/* ---------------- 退出登录 ---------------- */
const handleLogout = async () => {
  goMenuOpen.value = false
  navOpen.value = false
  await userStore.logout()
}

/* ---------------- 全局副作用 ---------------- */
const handleKeydown = (event: KeyboardEvent) => {
  if (event.key !== "Escape") return
  navOpen.value = false
  goMenuOpen.value = false
}

const handleResize = () => {
  if (isMobileViewport()) {
    collapsed.value = false
    return
  }
  navOpen.value = false
}

const handleDocumentClick = () => {
  goMenuOpen.value = false
}

const handleRouteChange = () => {
  navOpen.value = false
  goMenuOpen.value = false
}

watch(() => route.fullPath, handleRouteChange)
watch(pageTitle, (title) => {
  document.title = title + " · JUFE Algo"
})

onMounted(() => {
  chooseTheme(readStoredThemeChoice())
  syncAnnbarHeight()
  void loadAnnouncement()
  void refreshTeamState()
  void refreshTaskState()
  void refreshCultureState()
  void refreshAdminState()
  stopTeamUpdatedListener = onTeamUpdated(() => {
    void refreshTeamState()
  })
  stopTaskUpdatedListener = onTaskUpdated(() => {
    void refreshTaskState()
  })
  stopCultureUpdatedListener = onCultureUpdated(() => {
    void refreshCultureState()
    void refreshAdminState()
  })
  stopAdminTodoListener = onAdminTodoUpdated(() => {
    void refreshAdminState()
  })
  document.addEventListener("keydown", handleKeydown)
  document.addEventListener("click", handleDocumentClick)
  window.addEventListener("resize", handleResize)
})

onBeforeUnmount(() => {
  stopSystemThemeWatch()
  stopTeamUpdatedListener?.()
  stopTeamUpdatedListener = null
  stopTaskUpdatedListener?.()
  stopTaskUpdatedListener = null
  stopCultureUpdatedListener?.()
  stopCultureUpdatedListener = null
  stopAdminTodoListener?.()
  stopAdminTodoListener = null
  document.removeEventListener("keydown", handleKeydown)
  document.removeEventListener("click", handleDocumentClick)
  window.removeEventListener("resize", handleResize)
})
</script>

<style scoped>
/* ===== 壳：公告条 / 侧栏 / 顶栏 / 抽屉 ===== */
.app-shell {
  min-height: 100vh;
  padding-top: var(--ann);
  background: var(--bg);
  color: var(--ink);
}

/* 公告条：通栏置顶，内容居中 */
.annbar {
  position: fixed;
  left: 0;
  right: 0;
  top: 0;
  height: 40px;
  z-index: 35;
  display: flex;
  align-items: center;
  padding: 0 16px;
  background: var(--bg);
  border-bottom: 1px solid var(--line-soft);
  font-size: 13px;
}
.annbar-in {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  height: 100%;
}
.annbar .ann-msg {
  font-weight: 600;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.annbar .ann-date {
  color: var(--ink-3);
  font-size: 12px;
  flex: none;
}
.annbar .link {
  flex: none;
}

/* 侧栏 */
.sidebar {
  width: 256px;
  flex: none;
  background: var(--bg-2);
  border-right: 1px solid var(--line);
  position: fixed;
  left: 0;
  top: var(--ann);
  bottom: 0;
  display: flex;
  flex-direction: column;
  z-index: 86;
  transition:
    width 0.16s ease,
    transform 0.2s ease;
}
.sb-head {
  height: 64px;
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 0 12px 0 16px;
  flex: none;
}
.sb-brand {
  min-width: 0;
  flex: 1;
}
.brand-mark {
  width: 30px;
  height: 30px;
  border-radius: 7px;
  background: var(--card);
  object-fit: contain;
  flex: none;
}
.brand-txt {
  font-weight: 700;
  font-size: 15px;
  letter-spacing: 0.2px;
  line-height: 18px;
  white-space: nowrap;
}
.sb-toggle {
  flex: none;
  color: var(--ink-3);
}
.space-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  margin: 0 12px 12px;
  padding: 0 10px;
  border: 1px solid var(--line);
  border-radius: 10px;
  background: var(--card);
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
  flex: none;
  text-decoration: none;
}
.space-row:hover,
.space-row.on {
  border-color: var(--accent);
  color: var(--ink);
}
.space-row .sp-txt {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.space-row .sp-txt b {
  font-weight: 600;
  color: var(--ink);
}
.space-row .sp-chev {
  width: 16px;
  height: 16px;
  color: var(--ink-3);
}
.sb-nav {
  flex: 1;
  overflow: auto;
  padding: 8px 12px 12px;
}
.group-label {
  font-size: 11px;
  color: var(--ink-3);
  letter-spacing: 0.06em;
  padding: 12px 8px 4px;
  line-height: 17px;
}
.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 38px;
  padding: 0 8px;
  border-radius: 9px;
  color: var(--ink-2);
  font-size: 14px;
  cursor: pointer;
  text-decoration: none;
}
.nav-item:hover {
  background: var(--card-2);
  color: var(--ink);
}
.nav-item.on {
  background: var(--card-2);
  color: var(--ink);
  font-weight: 500;
}
.nav-item .ico {
  width: 18px;
  height: 18px;
  flex: none;
}
.sb-foot {
  border-top: 1px solid var(--line-soft);
  padding: 8px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: none;
}
.theme-row {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 8px;
  border-radius: 9px;
  color: var(--ink-2);
  font-size: 13px;
  flex: none;
}
.theme-seg {
  display: flex;
  margin-left: auto;
  padding: 2px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--card-2);
}
.theme-opt {
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font-size: 11px;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  cursor: pointer;
  font-family: var(--font);
  white-space: nowrap;
}
.theme-opt.on {
  background: var(--card);
  color: var(--ink);
  font-weight: 600;
}
.sb-user {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px;
  border-radius: 9px;
  cursor: pointer;
  background: transparent;
  border: 0;
  color: inherit;
  font-family: var(--font);
  text-align: left;
  width: 100%;
}
.sb-user:hover {
  background: var(--card-2);
}
.sb-user .nm {
  font-size: 13px;
  line-height: 18px;
}
.sb-user .role {
  font-size: 11px;
  color: var(--ink-3);
  line-height: 16px;
}

/* 内容区 */
.content {
  margin-left: 256px;
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  transition: margin-left 0.16s ease;
}
.topbar {
  height: 64px;
  display: flex;
  align-items: center;
  padding: 0 var(--pad-page);
  border-bottom: 1px solid var(--line-soft);
  background: var(--bg);
  position: sticky;
  top: var(--ann);
  z-index: 20;
  flex: none;
}
.topbar-in {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-width: 0;
}
.hamb {
  display: none;
  color: var(--ink-3);
}
.top-tt {
  min-width: 0;
  flex: 1;
}
.top-title {
  font-size: 16px;
  font-weight: 600;
  line-height: 20px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.top-sub {
  font-size: 12px;
  color: var(--ink-3);
  line-height: 16px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.top-right {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex: none;
}
.main {
  flex: 1;
  padding: 24px var(--pad-page);
  max-width: 1340px;
  width: 100%;
  margin: 0 auto;
  min-width: 0;
}

/* 去刷题菜单 */
.menu-wrap {
  position: relative;
}
.menu {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  width: 176px;
  z-index: 50;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 4px;
  box-shadow: var(--shadow);
}
.menu-i {
  display: flex;
  align-items: center;
  gap: 8px;
  height: 36px;
  padding: 0 8px;
  border-radius: 8px;
  font-size: 13px;
  color: var(--ink-2);
  cursor: pointer;
  text-decoration: none;
}
.menu-i:hover {
  background: var(--card-2);
  color: var(--ink);
}
.qi {
  width: 20px;
  height: 20px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  font-size: 9px;
  font-weight: 800;
  color: #fff;
  flex: none;
  background: var(--ink-3);
}
.qi[data-platform="AtCoder"] {
  background: var(--oj-atcoder);
}
.qi[data-platform="CodeForces"] {
  background: var(--oj-codeforces);
}
.qi[data-platform="NowCoder"] {
  background: var(--oj-nowcoder);
}
.qi[data-platform="LuoGu"] {
  background: var(--oj-luogu);
}
.qi[data-platform="LeetCode"] {
  background: var(--oj-leetcode);
}
.qi[data-platform="QOJ"] {
  background: var(--oj-qoj);
}

/* 遮罩 */
.scrim {
  position: fixed;
  left: 0;
  right: 0;
  top: var(--ann);
  bottom: 0;
  background: oklch(0% 0 0 / 0.4);
  z-index: 85;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s;
}

/* 折叠态（>860 才生效） */
.app-shell.is-collapsed .sidebar {
  width: 72px;
}
.app-shell.is-collapsed .sb-brand,
.app-shell.is-collapsed .space-row .sp-txt,
.app-shell.is-collapsed .space-row .sp-chev,
.app-shell.is-collapsed .group-label,
.app-shell.is-collapsed .nav-item span,
.app-shell.is-collapsed .theme-row,
.app-shell.is-collapsed .sb-user div {
  display: none;
}
.app-shell.is-collapsed .nav-item,
.app-shell.is-collapsed .sb-user {
  justify-content: center;
  padding: 0;
}
.app-shell.is-collapsed .sb-head {
  justify-content: center;
  height: 64px;
  padding: 0;
}
.app-shell.is-collapsed .brand-mark {
  display: none;
}
.app-shell.is-collapsed .space-row {
  justify-content: center;
  padding: 0;
}
.app-shell.is-collapsed .content {
  margin-left: 72px;
}

/* 登录 / 注册：不渲染壳 */
.app-shell.is-public {
  padding-top: 0;
}
.app-shell.is-public .content {
  margin-left: 0;
}
.app-shell.is-public .main {
  padding: 0;
  max-width: none;
}

/*
 * 过渡：去掉 180ms 淡出 + 180ms 淡入的串行等待。
 * 实测「并行淡入」会让新旧两页同时留在文档流里（页面高度 1044 → 1716 → 900，可见跳动），
 * 故保留 out-in：旧页 0ms 立即移除，新页只做 120ms 纯 opacity 淡入（总等待 120ms，无布局跳动）。
 */
.fade-enter-active {
  transition: opacity 0.12s ease;
}
.fade-leave-active {
  transition: none;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
/* 系统「减少动态效果」时不做过渡 */
@media (prefers-reduced-motion: reduce) {
  .fade-enter-active {
    transition: none;
  }
}

/* ≤860：抽屉 */
@media (max-width: 860px) {
  .sidebar {
    transform: translateX(-100%);
  }
  .app-shell.is-nav-open .sidebar {
    transform: none;
  }
  .app-shell.is-collapsed .sidebar {
    width: 256px;
  }
  .app-shell.is-collapsed .sb-brand,
  .app-shell.is-collapsed .space-row .sp-txt,
  .app-shell.is-collapsed .space-row .sp-chev,
  .app-shell.is-collapsed .group-label,
  .app-shell.is-collapsed .nav-item span,
  .app-shell.is-collapsed .theme-row,
  .app-shell.is-collapsed .sb-user div {
    display: revert;
  }
  .app-shell.is-collapsed .nav-item,
  .app-shell.is-collapsed .sb-user {
    justify-content: flex-start;
    padding: 0 8px;
  }
  .app-shell.is-collapsed .sb-head {
    justify-content: flex-start;
    padding: 0 12px 0 16px;
  }
  .app-shell.is-collapsed .brand-mark {
    display: grid;
  }
  .app-shell.is-collapsed .space-row {
    justify-content: flex-start;
    padding: 0 10px;
  }
  .content,
  .app-shell.is-collapsed .content {
    margin-left: 0;
  }
  .hamb {
    display: inline-flex;
  }
  .app-shell.is-nav-open .scrim {
    opacity: 1;
    pointer-events: auto;
  }
}

@media (max-width: 640px) {
  .annbar {
    padding: 0 12px;
  }
}

@media (max-width: 480px) {
  .ann-date {
    display: none;
  }
}

/* ===== 字重（2026-12-05 验收反馈：小字太细看不清，统一调粗一档） ===== */
.nav-item {
  font-weight: var(--fw-body);
}
.nav-item.on {
  font-weight: var(--fw-medium);
}
.group-label {
  font-weight: var(--fw-medium);
}
.top-sub {
  font-weight: var(--fw-body);
}
.sb-user .role {
  font-weight: var(--fw-body);
}
.theme-opt {
  font-weight: var(--fw-body);
}
.theme-opt.on {
  font-weight: var(--fw-medium);
}
.menu-i {
  font-weight: var(--fw-body);
}
.space-row {
  font-weight: var(--fw-body);
}
.annbar .ann-date {
  font-weight: var(--fw-body);
}

/* 侧栏红点：团队待审批 / 申请结果未读（token 取 bad，三主题一致） */
.nav-badge {
  margin-left: auto;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: var(--r-pill);
  background: var(--bad-soft);
  color: var(--bad);
  font-size: 10px;
  font-weight: var(--fw-bold);
  font-variant-numeric: tabular-nums;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
}
</style>
