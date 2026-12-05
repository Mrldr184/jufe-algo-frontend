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
    meta: { title: "排行榜", subtitle: "全站 / 班级 / 团队 · 可分享" },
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
    meta: { title: "全组状态", subtitle: "班级筛选 · 成员与本周训练概览" },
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
    // 后台（11 F-5 标准版）：父路由 = 面包屑 + sticky「← 后台首页」外壳，子页 URL 全部保持原样。
    // adminGuard 只挂父级：children 进入时父级守卫会执行（教师/助教/学生 → 首页）。
    path: "/dashboard",
    component: () => import("@/views/Dashboard/Layout.vue"),
    beforeEnter: adminGuard,
    meta: { title: "后台管理", subtitle: "管理员后台 · 7 项管理入口" },
    children: [
      {
        path: "",
        name: "Dashboard",
        component: () => import("@/views/Dashboard/Home.vue"),
        meta: { title: "后台管理", subtitle: "管理员后台 · 7 项管理入口" },
      },
      {
        path: "roster",
        name: "DashboardRoster",
        component: () => import("@/views/Dashboard/Roster.vue"),
        meta: { title: "名单导入", subtitle: "上传名单 · 历史记录" },
      },
      {
        path: "roster/:batchId(\\d+)",
        name: "DashboardRosterPreview",
        component: () => import("@/views/Dashboard/RosterPreview.vue"),
        meta: { title: "名单预览", subtitle: "差异预览 · 确认导入" },
      },
      {
        path: "classes",
        name: "DashboardClasses",
        component: () => import("@/views/Dashboard/Classes.vue"),
        meta: { title: "班级管理", subtitle: "行政班 / 选班班" },
      },
      {
        path: "users",
        name: "DashboardUsers",
        component: () => import("@/views/Dashboard/Users.vue"),
        meta: { title: "用户管理", subtitle: "学号 / 班级 / 角色 / 状态 / 重置密码" },
      },
      {
        path: "teams",
        name: "DashboardTeams",
        component: () => import("@/views/Dashboard/Teams.vue"),
        meta: { title: "团队管理", subtitle: "全站团队 · 强制解散 / 移出成员" },
      },
      {
        path: "culture",
        name: "DashboardCulture",
        component: () => import("@/views/Dashboard/Culture.vue"),
        meta: { title: "文化审核", subtitle: "学生投稿待审 · 通过 / 驳回" },
      },
      {
        path: "tasks",
        name: "DashboardTasks",
        component: () => import("@/views/Dashboard/Tasks.vue"),
        meta: { title: "任务管理", subtitle: "全站任务 · 归档" },
      },
      {
        path: "teachers",
        name: "DashboardTeachers",
        component: () => import("@/views/Dashboard/Teachers.vue"),
        meta: { title: "教师账号", subtitle: "教师列表 · 禁用 / 重置密码" },
      },
      {
        // 旧后台用户页已被 /dashboard/users 取代，保留重定向避免书签 404。
        path: "user",
        redirect: "/dashboard/users",
      },
      {
        // 旧版后台工具页保留（数据统计 / 运维设置 / 公告管理），组件不动、仅套上新壳。
        path: "statistics",
        name: "Statistics",
        component: () => import("@/views/Dashboard/Statistics.vue"),
        meta: { title: "数据统计（旧版）", subtitle: "后台数据概览" },
      },
      {
        path: "system",
        name: "System",
        component: () => import("@/views/Dashboard/System.vue"),
        meta: { title: "运维与系统设置（旧版）", subtitle: "服务健康 / 操作日志" },
      },
      {
        path: "bulletin",
        name: "DashboardBulletin",
        component: () => import("@/views/Dashboard/Bulletin.vue"),
        meta: { title: "公告管理", subtitle: "发布 / 编辑 / 删除公告" },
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

/** 顶栏 64px + 公告条 --ann + 12px 留白；与 design-system.css 的 #sec-* scroll-margin-top 同式 */
const stickyScrollOffset = (): number => {
  const ann = Number.parseFloat(
    getComputedStyle(document.documentElement).getPropertyValue("--ann"),
  )
  return 64 + (Number.isFinite(ann) ? ann : 0) + 12
}

/**
 * F-4/A：hash 滚动位置。目标元素不存在（懒加载页还没渲染）或在折叠区里不可见
 * （如 #plugin-sync）时返回 null，交给页面挂载/展开后自行定位。
 */
const hashScrollPosition = (
  hash: string,
): { el: string; top: number; behavior: "smooth" | "auto" } | null => {
  const id = hash.replace(/^#/, "")
  if (!id) return null
  const target = document.getElementById(id)
  if (!target || target.getClientRects().length === 0) return null
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches
  return {
    el: "#" + id,
    top: stickyScrollOffset(),
    behavior: reducedMotion ? "auto" : "smooth",
  }
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
  // PR7：配合 KeepAlive 缓存页 —— 浏览器后退恢复滚动位置，其余跳转回到顶部。
  // F-4/A：认 hash（#sec-* / #plugin-sync），带 sticky 顶栏偏移 + 平滑滚动。
  scrollBehavior(to, _from, savedPosition) {
    if (savedPosition) return savedPosition
    if (to.hash) return hashScrollPosition(to.hash) ?? { top: 0 }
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
