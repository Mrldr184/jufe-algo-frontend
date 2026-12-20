/**
 * 路由与守卫（F03；依据 《接口怎么走》 / 《页面与路由》 / 《权限与可见性》）。
 *
 * 分层：src/app 负责入口与守卫，src/pages 只做路由级编排，features 提供数据与组件。
 * 守卫口径（《页面与路由》）：
 * - meta.public：仅 /login、/register；其余要求会话已初始化且已登录。
 * - meta.requiresRole：staff = 助教/管理员/教师；admin = 仅管理员（不再维护第二套 adminGuard）。
 * - 不满足 → /403（显式页，不静默回首页）；未登录 → /login?redirect=<站内路径>。
 * - 全部页面都用动态 import 懒加载；菜单唯一来源是 src/app/nav.ts。
 */
import {
  createRouter,
  createWebHistory,
  type RouteLocation,
  type RouteLocationRaw,
  type RouteRecordRaw,
  type RouterHistory,
} from "vue-router"
import {
  useAuthStore,
  safeRedirect,
  landingPathFor,
  LOGIN_PATH,
  PROFILE_PATH,
} from "@/shared/stores/auth"

declare module "vue-router" {
  interface RouteMeta {
    /** 公开页（不需要会话） */
    public?: boolean
    /** 角色要求：staff（助教/管理员/教师）或 admin（仅管理员） */
    requiresRole?: "staff" | "admin"
    /** 页面标题（document.title 用） */
    title?: string
  }
}

const firstQueryValue = (value: unknown): string => {
  const raw = Array.isArray(value) ? value[0] : value
  return typeof raw === "string" ? raw : ""
}

/** 旧名单路径 → 统一页：学生名单页签优先；否则落导入日志并保留合法 status */
const legacyRosterRedirect = (to: RouteLocation): RouteLocationRaw => {
  if (firstQueryValue(to.query.tab) === "students") {
    return { path: "/dashboard/users-roster", query: { tab: "students" }, hash: to.hash }
  }
  const status = firstQueryValue(to.query.status)
  const query: Record<string, string> = { tab: "import" }
  if (status === "FAILED" || status === "SUCCEEDED") query.status = status
  return { path: "/dashboard/users-roster", query, hash: to.hash }
}

/** 旧用户路径 → 用户管理页签（旧页不读 query，全部丢弃） */
const legacyUsersRedirect = (): RouteLocationRaw => ({
  path: "/dashboard/users-roster",
  query: { tab: "users" },
})

/** 旧后台周报路径 → 内容管理规范页；只保留 period/anchor，其余 query 丢弃 */
const legacyReportsRedirect = (to: RouteLocation): RouteLocationRaw => {
  const query: Record<string, string> = {}
  for (const key of ["period", "anchor"] as const) {
    const value = firstQueryValue(to.query[key])
    if (value !== "") query[key] = value
  }
  return { path: "/content/reports", query, hash: to.hash }
}

/** 页面按目录懒加载（pages 下每个目录一个路由级页面） */
export const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "Home",
    component: () => import("@/pages/home/HomePage.vue"),
    meta: { title: "主页" },
  },
  {
    path: "/login",
    name: "Login",
    component: () => import("@/pages/login/LoginPage.vue"),
    meta: { public: true, title: "登录" },
  },
  {
    path: "/register",
    name: "Register",
    component: () => import("@/pages/register/RegisterPage.vue"),
    meta: { public: true, title: "注册" },
  },
  {
    // P03 是前端私有页（脚本 window.open 打开），不公开：未登录先去登录并带 redirect。
    path: "/plugin/authorize",
    name: "PluginAuthorize",
    component: () => import("@/pages/plugin-authorize/PluginAuthorizePage.vue"),
    meta: { title: "插件授权" },
  },

  /* ---- 训练 / 用户主页（《页面与路由》 P05/P06） ---- */
  {
    path: "/training",
    name: "Training",
    component: () => import("@/pages/training/TrainingPage.vue"),
    meta: { title: "训练" },
  },
  {
    path: "/users/:id",
    name: "UserProfile",
    component: () => import("@/pages/user-profile/UserProfilePage.vue"),
    meta: { title: "用户主页" },
  },

  /* ---- 我的（《页面与路由》 P07/P08/P09/P10/P11/P12） ---- */
  {
    path: PROFILE_PATH,
    name: "Profile",
    component: () => import("@/pages/me/ProfilePage.vue"),
    meta: { title: "我的资料" },
  },
  {
    path: "/me/achievements",
    name: "MyAchievements",
    component: () => import("@/pages/me/achievements/AchievementsPage.vue"),
    meta: { title: "称号与成就" },
  },
  {
    path: "/me/oj",
    name: "MeOj",
    component: () => import("@/pages/me/oj/MeOjPage.vue"),
    meta: { title: "OJ 绑定与同步" },
  },
  {
    path: "/userscript",
    name: "UserscriptHelp",
    component: () => import("@/pages/userscript-help/UserscriptHelpPage.vue"),
    meta: { title: "插件安装说明" },
  },
  {
    path: "/me/submissions",
    name: "MySubmissions",
    component: () => import("@/pages/me/submissions/MySubmissionsPage.vue"),
    meta: { title: "我的提交" },
  },
  {
    path: "/me/exports",
    name: "MyExports",
    component: () => import("@/pages/exports/MyExportsPage.vue"),
    meta: { title: "我的导出" },
  },
  {
    path: "/me/favorites",
    name: "MyFavorites",
    component: () => import("@/pages/favorites/FavoritesPage.vue"),
    meta: { title: "我的收藏" },
  },

  /* ---- 全站浏览（《页面与路由》 P13/P14） ---- */
  {
    path: "/rank",
    name: "Rank",
    component: () => import("@/pages/rank/RankPage.vue"),
    meta: { title: "排行榜" },
  },
  {
    path: "/classes/:id",
    name: "ClassDetail",
    component: () => import("@/pages/class-detail/ClassDetailPage.vue"),
    meta: { title: "班级详情" },
  },

  /* ---- 团队（P15/P16） ---- */
  {
    path: "/teams",
    name: "Teams",
    component: () => import("@/pages/teams/TeamsPage.vue"),
    meta: { title: "团队" },
  },
  {
    path: "/teams/applications",
    name: "TeamApplications",
    component: () => import("@/pages/teams/TeamApplicationsPage.vue"),
    meta: { title: "入队申请" },
  },
  {
    path: "/teams/:id",
    name: "TeamDetail",
    component: () => import("@/pages/teams/TeamDetailPage.vue"),
    meta: { title: "团队详情" },
  },

  /* ---- 任务（P17/P18/P19）：/tasks/new 必须在 /tasks/:id 之前 ---- */
  {
    path: "/tasks",
    name: "Tasks",
    component: () => import("@/pages/tasks/TasksPage.vue"),
    meta: { title: "作业/任务" },
  },
  {
    path: "/tasks/new",
    name: "TaskNew",
    component: () => import("@/pages/tasks/TaskFormPage.vue"),
    meta: { requiresRole: "staff", title: "新建作业/任务" },
  },
  {
    path: "/tasks/:id/edit",
    name: "TaskEdit",
    component: () => import("@/pages/tasks/TaskFormPage.vue"),
    meta: { requiresRole: "staff", title: "修改作业/任务" },
  },
  {
    path: "/tasks/:id",
    name: "TaskDetail",
    component: () => import("@/pages/tasks/TaskDetailPage.vue"),
    meta: { title: "作业/任务详情" },
  },

  /* ---- 比赛（P20/P21）：赛历已是 /contests 的一个 tab，旧路径保留永久 redirect ---- */
  {
    path: "/contests",
    name: "Contests",
    component: () => import("@/pages/contests/ContestsPage.vue"),
    meta: { title: "比赛" },
  },
  {
    path: "/contest-calendar",
    name: "ContestCalendar",
    redirect: { path: "/contests", query: { tab: "calendar" } },
  },
  {
    path: "/contests/:id",
    name: "ContestDetail",
    component: () => import("@/pages/contests/ContestDetailPage.vue"),
    meta: { title: "比赛排行榜" },
  },

  /* ---- 文化（P23~P27）：静态段在前，动态段 /culture/:id 放最后 ---- */
  {
    path: "/culture",
    name: "CultureList",
    component: () => import("@/pages/culture/CultureListPage.vue"),
    meta: { title: "文化天地" },
  },
  {
    path: "/culture/new",
    name: "CultureNew",
    component: () => import("@/pages/culture/CultureEditorPage.vue"),
    meta: { title: "文化投稿" },
  },
  {
    path: "/culture/review",
    name: "CultureReview",
    component: () => import("@/pages/culture/CultureReviewPage.vue"),
    meta: {
      requiresRole: "staff",
      title: "文化审核",
    },
  },
  {
    path: "/culture/honors",
    name: "HonorWall",
    component: () => import("@/pages/culture/HonorWallPage.vue"),
    meta: { title: "荣誉墙" },
  },
  {
    path: "/culture/:id",
    name: "CultureDetail",
    component: () => import("@/pages/culture/CultureDetailPage.vue"),
    meta: { title: "文化详情" },
  },
  {
    path: "/culture/:id/edit",
    name: "CultureEdit",
    component: () => import("@/pages/culture/CultureEditorPage.vue"),
    meta: { title: "编辑文章" },
  },

  /* ---- 内容（P28/P29）：/bulletins/new 必须在 /bulletins/:id 之前 ---- */
  {
    path: "/bulletins",
    name: "BulletinList",
    component: () => import("@/pages/content/bulletins/BulletinListPage.vue"),
    meta: { title: "公告" },
  },
  {
    path: "/bulletins/new",
    name: "BulletinNew",
    component: () => import("@/pages/content/bulletins/BulletinEditorPage.vue"),
    meta: {
      requiresRole: "staff",
      title: "发布公告",
    },
  },
  {
    path: "/bulletins/:id",
    name: "BulletinDetail",
    component: () => import("@/pages/content/bulletins/BulletinDetailPage.vue"),
    meta: { title: "公告详情" },
  },
  {
    path: "/bulletins/:id/edit",
    name: "BulletinEdit",
    component: () => import("@/pages/content/bulletins/BulletinEditorPage.vue"),
    meta: {
      requiresRole: "staff",
      title: "编辑公告",
    },
  },
  {
    path: "/content/reports",
    name: "ContentReports",
    component: () => import("@/pages/content/reports/ContentReportsPage.vue"),
    meta: { requiresRole: "staff", title: "周报与月报" },
  },
  {
    // 会话消息已从产品下线：旧列表链接回主页，不留空白页
    path: "/messages",
    redirect: "/",
  },
  {
    // 群发已从产品下线：旧通知页链接跳到公告页，不留空白页
    path: "/messages/notifications",
    redirect: "/bulletins",
  },
  {
    // 会话消息已从产品下线：旧会话深链回主页（peer 无处可去，不保留 query）
    path: "/messages/:conversationId",
    redirect: "/",
  },
  {
    // 群发已下线：旧发布链接跳到发布公告（目标路由仍走 staff 守卫）
    path: "/broadcasts/new",
    redirect: "/bulletins/new",
  },

  /* ---- 全组状态已并入排行榜「班级总览」：旧路径公开 redirect（不挂组件） ---- */
  {
    path: "/coach/overview",
    redirect: { path: "/rank", query: { tab: "classes" } },
  },

  /* ---- 后台（《页面与路由》 A01~A11，统一 /dashboard/*；全部仅管理员） ---- */
  {
    path: "/dashboard",
    name: "AdminHome",
    component: () => import("@/pages/admin/home/AdminHomePage.vue"),
    meta: { requiresRole: "admin", title: "后台首页" },
  },
  {
    path: "/dashboard/reports",
    // 报告已迁入内容管理（staff）；旧链接先落到规范页再走 staff 守卫
    redirect: legacyReportsRedirect,
  },
  {
    path: "/dashboard/users-roster",
    name: "AdminUsersRoster",
    component: () => import("@/pages/admin/users-roster/AdminUsersRosterPage.vue"),
    meta: { requiresRole: "admin", title: "用户与名单" },
  },
  {
    path: "/dashboard/users",
    redirect: legacyUsersRedirect,
    meta: { requiresRole: "admin", title: "用户与名单" },
  },
  {
    path: "/dashboard/teachers",
    name: "AdminTeachers",
    component: () => import("@/pages/admin/teachers/AdminTeachersPage.vue"),
    meta: { requiresRole: "admin", title: "教师账号" },
  },
  {
    path: "/dashboard/roster",
    redirect: legacyRosterRedirect,
    meta: { requiresRole: "admin", title: "用户与名单" },
  },
  {
    // 旧导入详情深链不再有页面；永久跳到统一页的导入日志，避免 404
    path: "/dashboard/roster/:batchId",
    redirect: legacyRosterRedirect,
    meta: { requiresRole: "admin", title: "用户与名单" },
  },
  {
    path: "/dashboard/classes",
    name: "AdminClasses",
    component: () => import("@/pages/admin/classes/AdminClassesPage.vue"),
    meta: { requiresRole: "admin", title: "班级管理" },
  },
  {
    path: "/dashboard/teams",
    name: "AdminTeams",
    component: () => import("@/pages/admin/teams/AdminTeamsPage.vue"),
    meta: { requiresRole: "admin", title: "团队管理" },
  },
  {
    path: "/dashboard/culture",
    name: "AdminCulture",
    component: () => import("@/pages/admin/culture/AdminCulturePage.vue"),
    meta: {
      requiresRole: "admin",
      title: "文化管理（后台）",
    },
  },
  {
    path: "/dashboard/tasks",
    name: "AdminTasks",
    component: () => import("@/pages/admin/tasks/AdminTasksPage.vue"),
    meta: { requiresRole: "admin", title: "作业/任务管理" },
  },
  {
    path: "/dashboard/bulletins",
    name: "AdminBulletins",
    component: () => import("@/pages/admin/bulletins/AdminBulletinsPage.vue"),
    meta: {
      requiresRole: "admin",
      title: "公告管理",
    },
  },
  {
    path: "/dashboard/system",
    name: "AdminSystem",
    component: () => import("@/pages/admin/system/AdminSystemPage.vue"),
    meta: {
      requiresRole: "admin",
      title: "运维与系统",
    },
  },
  {
    path: "/dashboard/sync-jobs",
    name: "AdminSyncJobs",
    component: () => import("@/pages/admin/sync-jobs/AdminSyncJobsPage.vue"),
    meta: { requiresRole: "admin", title: "同步作业" },
  },

  /* ---- 旧 /admin/* 兼容：永久 redirect 到 /dashboard/*，避免死链 ---- */
  { path: "/admin", redirect: "/dashboard" },
  { path: "/admin/users", redirect: legacyUsersRedirect },
  { path: "/admin/teachers", redirect: "/dashboard/teachers" },
  { path: "/admin/roster", redirect: legacyRosterRedirect },
  { path: "/admin/roster/:batchId", redirect: legacyRosterRedirect },
  { path: "/admin/classes", redirect: "/dashboard/classes" },
  { path: "/admin/teams", redirect: "/dashboard/teams" },
  { path: "/admin/tasks", redirect: "/dashboard/tasks" },
  { path: "/admin/sync-jobs", redirect: "/dashboard/sync-jobs" },
  { path: "/admin/operation-logs", redirect: "/dashboard/system?tab=logs" },
  { path: "/admin/system-configs", redirect: "/dashboard/system?tab=config" },

  {
    path: "/403",
    name: "Forbidden",
    component: () => import("@/pages/forbidden/ForbiddenPage.vue"),
    meta: { title: "无权限" },
  },
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/pages/not-found/NotFoundPage.vue"),
    meta: { public: true, title: "页面不存在" },
  },
]

/**
 * 建路由实例并挂守卫（传入 history，测试可用内存 history 跑真实路由表）。
 * 生产用 createWebHistory，单测用 createMemoryHistory。
 */
export const createAppRouter = (history: RouterHistory) => {
  const router = createRouter({
    history,
    routes,
    scrollBehavior: () => ({ top: 0 }),
  })

  /** 全局前置守卫：会话恢复 → 登录校验 → 角色校验 */
  router.beforeEach(async (to) => {
    const auth = useAuthStore()
    const isPublic = to.meta.public === true

    // 公开页：已登录访问 /login 时回落地页（避免重复登录）
    if (isPublic) {
      if (to.name === "Login" || to.name === "Register") {
        await auth.ensureInitialized()
        if (auth.isLogin) {
          return { path: landingPathFor(auth.role) }
        }
      }
      return true
    }

    // 私有页：先恢复会话（并发去重，失败可重试）
    const loggedIn = await auth.ensureInitialized()
    if (!loggedIn) {
      return { path: LOGIN_PATH, query: { redirect: safeRedirect(to.fullPath) } }
    }

    // 初始/临时密码：除本页/403/404 外一律导向改密（《用户与登录》 #6 的 403 FAILED_PRECONDITION 前置）
    if (
      auth.mustChangePassword &&
      to.name !== "Profile" &&
      to.name !== "Forbidden" &&
      to.name !== "NotFound"
    ) {
      return { path: PROFILE_PATH, query: { mustChange: "1" } }
    }

    // 角色守卫（后端仍会二次校验；前端只做显示/路由守卫 —— 《权限与可见性》 末句）
    if (to.meta.requiresRole === "admin" && !auth.isAdmin) {
      return { name: "Forbidden", query: { from: to.fullPath, reason: "admin" } }
    }
    if (to.meta.requiresRole === "staff" && !auth.isStaff) {
      return { name: "Forbidden", query: { from: to.fullPath, reason: "staff" } }
    }
    return true
  })

  /** 全局后置：设置文档标题（壳的 title 单一来源） */
  router.afterEach((to) => {
    const title = to.meta.title
    document.title = title ? `${title} · JUFE Algo` : "JUFE Algo"
  })

  return router
}

export const router = createAppRouter(createWebHistory(import.meta.env.BASE_URL))

export default router
