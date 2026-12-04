import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router"
import { useUserStore } from "@/stores/user"

declare module "vue-router" {
  interface RouteMeta {
    /** 仅登录页、注册页公开；其余页面都要求会话已完成初始化且已登录 */
    public?: boolean
  }
}

// 管理员守卫路由
const adminGuard = (to: any, from: any, next: any) => {
  const userStore = useUserStore()
  if (userStore.isAdmin) {
    next()
  } else {
    next({
      name: "Home",
    })
  }
}

// 教练守卫路由
const coachGuard = (to: any, from: any, next: any) => {
  const userStore = useUserStore()
  if (userStore.isAdmin || userStore.isCoach) {
    next()
  } else {
    next({
      name: "Home",
    })
  }
}

const routes: RouteRecordRaw[] = [
  {
    path: "/",
    name: "Home",
    component: () => import("@/views/Home.vue"),
  },
  {
    path: "/profile",
    name: "Profile",
    component: () => import("@/views/Profile.vue"),
  },
  {
    path: "/changeProfile",
    name: "ChangeProfile",
    component: () => import("@/views/ChangeProfile.vue"),
  },
  {
    path: "/allActivities",
    name: "AllActivities",
    component: () => import("@/views/AllActivities.vue"),
  },
  {
    path: "/statistics",
    name: "Statistics Overview",
    component: () => import("@/views/StatisticsOverview.vue"),
  },
  {
    path: "/login",
    name: "Login",
    component: () => import("@/views/Login.vue"),
    meta: { public: true },
  },
  {
    path: "/register",
    name: "Register",
    component: () => import("@/views/Register.vue"),
    meta: { public: true },
  },
  // {
  //   path: '/rank',
  //   name: 'Rank',
  //   component: () => import('@/views/Rank.vue')
  // },
  {
    path: "/dashboard",
    name: "Dashboard",
    component: () => import("@/views/Dashboard.vue"),
    beforeEnter: coachGuard,
    redirect: "/dashboard/statistics",
    children: [
      {
        path: "group",
        name: "Group",
        component: () => import("@/views/Dashboard/Group.vue"),
      },
      {
        path: "user",
        name: "User",
        component: () => import("@/views/Dashboard/User.vue"),
      },
      {
        path: "statistics",
        name: "Statistics",
        component: () => import("@/views/Dashboard/Statistics.vue"),
      },
      {
        path: "system",
        name: "System",
        component: () => import("@/views/Dashboard/System.vue"),
        beforeEnter: adminGuard,
      },
      {
        // 公告管理：后台页此前是孤儿页面（LIVE-30），挂到 dashboard 下复用 coachGuard。
        // 权限与后端 CanManageBulletin 一致：教练 / 管理员可发公告。
        path: "bulletin",
        name: "DashboardBulletin",
        component: () => import("@/views/Dashboard/Bulletin.vue"),
      },
    ],
  },
  {
    path: "/bulletin",
    name: "Messages",
    component: () => import("@/views/Bulletin.vue"),
  },
  {
    path: "/contest",
    name: "Contest",
    component: () => import("@/views/Contest.vue"),
  },
  {
    path: "/contest/:id",
    name: "Contest Details",
    component: () => import("@/views/Contest/Details.vue"),
  },
  {
    path: "/star",
    name: "Star",
    component: () => import("@/views/Star.vue"),
  },
  {
    path: "/problem",
    name: "Problem",
    component: () => import("@/views/Problem.vue"),
  },
  {
    path: "/problem/upload",
    name: "Problem Upload",
    component: () => import("@/views/Problem/Upload.vue"),
  },
  {
    // 浏览器插件授权页：由油猴脚本 window.open 打开，复用全局登录守卫（?redirect 回跳）。
    // 契约见 docs/implementation_plan.md v5 §6.4.1。
    path: "/plugin/sync/authorize",
    name: "PluginSyncAuthorize",
    component: () => import("@/views/plugin/SyncAuthorize.vue"),
  },
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/views/NotFound.vue"),
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

// 全局登录守卫：仅 meta.public（/login、/register）放行；
// 其余路由先 await ensureInitialized()（并发去重），未登录跳 /login?redirect=...
router.beforeEach(async (to) => {
  if (to.meta.public) return true
  const userStore = useUserStore()
  const loggedIn = await userStore.ensureInitialized()
  if (loggedIn) return true
  return {
    path: "/login",
    query: {
      redirect: to.fullPath,
    },
  }
})

export default router
