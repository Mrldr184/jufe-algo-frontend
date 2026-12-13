/**
 * 侧栏菜单的唯一真相源（附录 J §2 第 8 条）。
 *
 * - App.vue 只负责渲染，不再写死任何导航项；新增页面必须在这里登记。
 * - 角色过滤口径与 J §4「导航可见性」一致：
 *   authenticated = 登录即可；staff = 助教/管理员/教师；admin = 仅管理员；
 *   non-teacher = 登录且非教师（OJ 绑定与插件安装说明对教师隐藏——教师无 OJ 段；
 *   「我的导出」对教师保留：教师可以从班级/团队/任务详情发起导出）。
 * - 徽标（badge）只声明「挂在哪个入口」，具体数字由 App.vue 的 composable 提供；
 *   未读数展示格式见 formatUnreadBadge（0 不显示、>99 显示 99+）。
 */
export type NavBadgeKey = "task" | "team" | "messages" | "broadcasts"

/** 菜单可见性角色口径（guest 仅未登录时可见） */
export type NavRole = "guest" | "authenticated" | "staff" | "admin" | "non-teacher"

export interface NavItem {
  /** 稳定 key（测试与渲染用，不与路由名耦合） */
  key: string
  label: string
  route: string
  /** 不填 = 继承所属分组 */
  role?: NavRole
  badge?: NavBadgeKey
}

export interface NavSection {
  key: string
  /** 分组标题（侧栏折叠时做组头，可点击展开 / 收起） */
  label?: string
  role?: NavRole
  /** 分组级未读合计（社区与内容分组用） */
  badge?: "total-unread"
  /** 是否默认展开；不填 = 展开（PR1 外壳：6 组默认全部展开） */
  defaultOpen?: boolean
  items: NavItem[]
}

export interface NavContext {
  isLogin: boolean
  isTeacher: boolean
  isStaff: boolean
  isAdmin: boolean
}

/** 侧栏分组与入口（顺序即展示顺序；覆盖附录 J 的全部页面入口） */
export const NAV_SECTIONS: NavSection[] = [
  {
    key: "main",
    label: "主菜单",
    role: "authenticated",
    defaultOpen: true,
    items: [
      { key: "home", label: "主页", route: "/" },
      { key: "training", label: "训练", route: "/training" },
      { key: "rank", label: "排行榜", route: "/rank" },
      { key: "tasks", label: "任务", route: "/tasks", badge: "task" },
      { key: "teams", label: "团队", route: "/teams", badge: "team" },
      { key: "contests", label: "比赛", route: "/contests" },
    ],
  },
  {
    key: "community",
    label: "社区与内容",
    role: "authenticated",
    badge: "total-unread",
    defaultOpen: true,
    items: [
      { key: "culture", label: "文化天地", route: "/culture" },
      { key: "store", label: "文创商店", route: "/store" },
      { key: "favorites", label: "我的收藏", route: "/me/favorites" },
      { key: "bulletins", label: "公告", route: "/bulletins" },
      { key: "messages", label: "私信", route: "/messages", badge: "messages" },
      {
        key: "notifications",
        label: "消息中心",
        route: "/messages/notifications",
        badge: "broadcasts",
      },
    ],
  },
  {
    key: "mine",
    label: "我的",
    role: "authenticated",
    defaultOpen: true,
    items: [
      { key: "profile", label: "我的资料", route: "/me/profile" },
      { key: "achievements", label: "称号与成就", route: "/me/achievements" },
      { key: "submissions", label: "我的提交", route: "/me/submissions" },
      { key: "exports", label: "我的导出", route: "/me/exports" },
      // 接入仍是同一件事的上/下游：OJ 绑定紧跟插件安装说明，收在「我的」末尾
      { key: "oj", label: "OJ 绑定", route: "/me/oj", role: "non-teacher" },
      { key: "userscript", label: "插件安装说明", route: "/userscript", role: "non-teacher" },
    ],
  },
  {
    key: "staff",
    label: "内容管理",
    role: "staff",
    defaultOpen: true,
    items: [
      { key: "coach-overview", label: "全组状态", route: "/coach/overview" },
      { key: "culture-review", label: "文化审核", route: "/culture/review" },
      { key: "bulletin-new", label: "发布公告", route: "/bulletins/new" },
      { key: "broadcast-new", label: "发送群发", route: "/broadcasts/new" },
    ],
  },
  {
    key: "admin",
    label: "后台管理",
    role: "admin",
    defaultOpen: true,
    items: [
      { key: "admin-home", label: "后台首页", route: "/dashboard" },
      { key: "admin-users", label: "用户管理", route: "/dashboard/users" },
      { key: "admin-teachers", label: "教师账号", route: "/dashboard/teachers" },
      { key: "admin-roster", label: "名单管理", route: "/dashboard/roster" },
      { key: "admin-classes", label: "班级管理", route: "/dashboard/classes" },
      { key: "admin-teams", label: "团队管理", route: "/dashboard/teams" },
      { key: "admin-culture", label: "文化审核", route: "/dashboard/culture" },
      { key: "admin-tasks", label: "任务管理", route: "/dashboard/tasks" },
      { key: "admin-bulletins", label: "公告管理", route: "/dashboard/bulletins" },
      { key: "admin-system", label: "运维与系统", route: "/dashboard/system" },
      // 附录 J 未列 A12（W3e-06 已实现同步作业页）；作为 J 缺口扩展入口保留，页头已注明。
      { key: "admin-sync-jobs", label: "同步作业", route: "/dashboard/sync-jobs" },
    ],
  },
  {
    key: "guest",
    label: "游客",
    role: "guest",
    defaultOpen: true,
    items: [
      { key: "login", label: "登录", route: "/login" },
      { key: "register", label: "注册 / 认领", route: "/register" },
    ],
  },
]

/** 角色是否满足可见性（导出以便单测直接覆盖矩阵） */
export const roleVisible = (role: NavRole | undefined, ctx: NavContext): boolean => {
  switch (role) {
    case "guest":
      return !ctx.isLogin
    case "authenticated":
      return ctx.isLogin
    case "staff":
      return ctx.isStaff
    case "admin":
      return ctx.isAdmin
    case "non-teacher":
      return ctx.isLogin && !ctx.isTeacher
    default:
      return true
  }
}

/** 过滤分组：分组级 role 与逐项 role 都满足才展示（空分组整组隐藏） */
export const visibleNavSections = (ctx: NavContext): NavSection[] =>
  NAV_SECTIONS.map((section) => {
    if (!roleVisible(section.role, ctx)) return null
    const items = section.items.filter((item) => roleVisible(item.role ?? section.role, ctx))
    if (!items.length) return null
    return { ...section, items }
  }).filter((section): section is NavSection => section !== null)

/** 当前上下文下所有可点击的菜单目标（路由对齐测试用来断言无死链） */
export const navRouteTargets = (ctx: NavContext): string[] =>
  visibleNavSections(ctx).flatMap((section) => section.items.map((item) => item.route))

/**
 * 侧栏未读徽标（W5-10）：0 不显示；1..99 显示原值；超过 99 显示 "99+"。
 */
export const formatUnreadBadge = (count: number): string => {
  const normalized = Number.isFinite(count) ? Math.trunc(count) : 0
  if (normalized <= 0) return ""
  return normalized > 99 ? "99+" : String(normalized)
}
