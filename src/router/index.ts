import { createRouter, createWebHistory, type RouteRecordRaw } from "vue-router"
import { useUserStore } from "@/stores/user"

declare module "vue-router" {
  interface RouteMeta {
    /** 仅登录页、注册页公开；其余页面都要求会话已完成初始化且已登录 */
    public?: boolean
    /** 顶栏主标题（壳的文案唯一来源） */
    title?: string
    /** 顶栏副标题 */
    subtitle?: string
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

// 全组状态守卫：教师（role3）/ 助教（role1）/ 管理员（role2）可进，学生侧导航不显示入口。
const teacherGuard = (to: any, from: any, next: any) => {
  const userStore = useUserStore()
  if (userStore.isAdmin || userStore.isCoach || userStore.isTeacher) {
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
    meta: { title: "主页", subtitle: "今天也来刷两题吧" },
  },
  {
    path: "/training",
    name: "Training",
    component: () => import("@/views/Training.vue"),
    meta: { title: "训练", subtitle: "热力图与趋势" },
  },
  {
    path: "/profile",
    name: "Profile",
    component: () => import("@/views/Profile.vue"),
    meta: { title: "用户主页", subtitle: "刷题数据与队伍信息" },
  },
  {
    path: "/changeProfile",
    name: "ChangeProfile",
    component: () => import("@/views/ChangeProfile.vue"),
    meta: { title: "我的资料", subtitle: "账号信息 · 学籍班级 · OJ 绑定 · 安全 · 偏好 · 隐私" },
  },
  {
    path: "/allActivities",
    name: "AllActivities",
    component: () => import("@/views/AllActivities.vue"),
    meta: { title: "动态", subtitle: "全站提交动态" },
  },
  {
    path: "/statistics",
    name: "Statistics Overview",
    component: () => import("@/views/StatisticsOverview.vue"),
    meta: { title: "数据统计", subtitle: "全站数据概览" },
  },
  {
    path: "/login",
    name: "Login",
    component: () => import("@/views/Login.vue"),
    meta: { public: true, title: "登录", subtitle: "" },
  },
  {
    path: "/register",
    name: "Register",
    component: () => import("@/views/Register.vue"),
    meta: { public: true, title: "注册", subtitle: "" },
  },
  {
    path: "/rank",
    name: "Rank",
    component: () => import("@/views/Rank.vue"),
    meta: { title: "排行榜", subtitle: "全站 / 团队排名" },
  },
  {
    // 二期团队（申请制）：我的团队 + 全站团队列表 + 我的申请。
    path: "/teams",
    name: "Teams",
    component: () => import("@/views/Teams.vue"),
    meta: { title: "团队", subtitle: "我的团队 · 全站团队 · 申请加入" },
  },
  {
    path: "/teams/:id",
    name: "TeamDetail",
    component: () => import("@/views/Teams/Detail.vue"),
    meta: { title: "团队详情", subtitle: "成员 · 统计 · 公告" },
  },
  {
    // 全组状态：教师 / 助教 / 管理员的落地页，学生侧导航不显示入口。
    path: "/coach/overview",
    name: "CoachOverview",
    component: () => import("@/views/CoachOverview.vue"),
    beforeEnter: teacherGuard,
    meta: { title: "全组状态", subtitle: "成员与本周训练概览" },
  },
  {
    // 二期文化：5 栏目（4 文章栏目 + 荣誉墙结构化记录）、投稿/审核、荣誉墙、我的收藏。
    path: "/culture",
    name: "Culture",
    component: () => import("@/views/Culture.vue"),
    meta: { title: "文化", subtitle: "5 栏目 · 投稿 · 荣誉墙" },
  },
  {
    path: "/culture/new",
    name: "CultureCreate",
    component: () => import("@/views/Culture/Form.vue"),
    meta: { title: "发布内容", subtitle: "栏目 · 封面 · 标签 · Markdown 正文" },
  },
  {
    path: "/culture/review",
    name: "CultureReview",
    component: () => import("@/views/Culture/Review.vue"),
    beforeEnter: teacherGuard,
    meta: { title: "文化审核", subtitle: "待审 · 通过 · 驳回" },
  },
  {
    path: "/culture/honors",
    name: "CultureHonors",
    component: () => import("@/views/Culture/Honors.vue"),
    meta: { title: "荣誉墙", subtitle: "获奖记录与荣誉长文" },
  },
  {
    path: "/culture/:id(\\d+)",
    name: "CultureDetail",
    component: () => import("@/views/Culture/Detail.vue"),
    meta: { title: "文化文章", subtitle: "Markdown · 点赞收藏 · 分享" },
  },
  {
    path: "/culture/:id(\\d+)/edit",
    name: "CultureEdit",
    component: () => import("@/views/Culture/Form.vue"),
    meta: { title: "编辑文章", subtitle: "学生修改后需重新审核" },
  },
  {
    // 我的收藏：文化文章收藏（与浏览组 OJ 收藏 /star 区分）。
    path: "/favorites",
    name: "Favorites",
    component: () => import("@/views/Favorites.vue"),
    meta: { title: "我的收藏", subtitle: "收藏的文化文章" },
  },
  {
    // 二期任务：我收到的 / 我布置的（教师/助教/管理员），详情与建任务见下。
    path: "/tasks",
    name: "Tasks",
    component: () => import("@/views/Tasks.vue"),
    meta: { title: "任务", subtitle: "进行中 · 已完成 · 我发起的任务" },
  },
  {
    path: "/tasks/new",
    name: "TaskCreate",
    component: () => import("@/views/Tasks/Form.vue"),
    meta: { title: "新建任务", subtitle: "三类任务项 · 多布置对象 · 时间窗" },
  },
  {
    path: "/tasks/:id(\\d+)",
    name: "TaskDetail",
    component: () => import("@/views/Tasks/Detail.vue"),
    meta: { title: "任务详情", subtitle: "任务项 · 完成情况 · 统计与导出" },
  },
  {
    path: "/tasks/:id(\\d+)/edit",
    name: "TaskEdit",
    component: () => import("@/views/Tasks/Form.vue"),
    meta: { title: "编辑任务", subtitle: "保存 = 归档旧任务 + 新建任务" },
  },
  {
    path: "/dashboard",
    name: "Dashboard",
    component: () => import("@/views/Dashboard.vue"),
    // 后台仅管理员（role2）；教师/助教直接访问会被拦回首页。
    beforeEnter: adminGuard,
    redirect: "/dashboard/statistics",
    meta: { title: "后台管理", subtitle: "管理员后台" },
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
        // 父路由已统一 adminGuard；子路由保留显式守卫，语义自解释。
        beforeEnter: adminGuard,
      },
      {
        // 公告管理：后台页此前是孤儿页面（LIVE-30），挂到 dashboard 下复用父级 adminGuard。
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
    meta: { title: "消息", subtitle: "站内公告与私信" },
  },
  {
    path: "/contest",
    name: "Contest",
    component: () => import("@/views/Contest.vue"),
    meta: { title: "比赛", subtitle: "比赛列表与站内榜" },
  },
  {
    path: "/contest/:id",
    name: "Contest Details",
    component: () => import("@/views/Contest/Details.vue"),
    meta: { title: "比赛", subtitle: "比赛详情与站内榜" },
  },
  {
    path: "/star",
    name: "Star",
    component: () => import("@/views/Star.vue"),
    meta: { title: "收藏", subtitle: "我的收藏" },
  },
  {
    path: "/problem",
    name: "Problem",
    component: () => import("@/views/Problem.vue"),
    meta: { title: "题目", subtitle: "题库" },
  },
  {
    path: "/problem/upload",
    name: "Problem Upload",
    component: () => import("@/views/Problem/Upload.vue"),
    meta: { title: "上传题目", subtitle: "题目管理" },
  },
  {
    // 浏览器插件授权页：由油猴脚本 window.open 打开，复用全局登录守卫（?redirect 回跳）。
    // 契约见 docs/implementation_plan.md v5 §6.4.1。
    path: "/plugin/sync/authorize",
    name: "PluginSyncAuthorize",
    component: () => import("@/views/plugin/SyncAuthorize.vue"),
    meta: { title: "插件授权", subtitle: "浏览器同步授权" },
  },
  {
    path: "/:pathMatch(.*)*",
    name: "NotFound",
    component: () => import("@/views/NotFound.vue"),
    meta: { title: "页面不存在", subtitle: "404" },
  },
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // PR7：配合 KeepAlive 缓存页 —— 浏览器后退恢复滚动位置，其余跳转回到顶部。
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    return { top: 0 }
  },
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
