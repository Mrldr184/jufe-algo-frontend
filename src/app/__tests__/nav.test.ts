/**
 * 侧栏菜单：nav.ts 是唯一菜单源。
 *
 * 覆盖：
 * - 未读徽标格式（0 不显示 / 1..99 原值 / >99 99+）；
 * - 角色过滤矩阵：游客 / 学生 / 助教 / 教师 / 管理员；
 * - 侧栏目标全部是站内绝对路径（配合路由对齐测试断言无死链）。
 */
import { describe, expect, it } from "vitest"
import {
  NAV_SECTIONS,
  formatUnreadBadge,
  navRouteTargets,
  roleVisible,
  type NavContext,
} from "@/app/nav"

const ctxOf = (role: "guest" | "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN"): NavContext => ({
  isLogin: role !== "guest",
  isTeacher: role === "TEACHER",
  isStaff: role === "ASSISTANT" || role === "TEACHER" || role === "ADMIN",
  isAdmin: role === "ADMIN",
})

const routesOf = (role: "guest" | "STUDENT" | "ASSISTANT" | "TEACHER" | "ADMIN"): string[] =>
  navRouteTargets(ctxOf(role))

const missingAdminItem = (path: string): string => "后台菜单缺少 " + path
const roleExpectsReports = (role: string): string => role + " 应看到周报与月报"
const roleMissesReports = (role: string): string => role + " 不应看到周报与月报"
const roleMissesUsersRoster = (role: string): string => role + " 不应看到用户与名单"
const roleStillSeesNotifications = (role: string): string => role + " 仍能进入未读通知页"
const roleStillSeesBroadcast = (role: string): string => role + " 仍能进入发送群发"
const roleStillSeesMessages = (role: string): string => role + " 仍能进入私信"

describe("侧栏未读徽标（W5-10）", () => {
  it("没有未读时不显示", () => {
    expect(formatUnreadBadge(0)).toBe("")
    expect(formatUnreadBadge(-1)).toBe("")
    expect(formatUnreadBadge(Number.NaN)).toBe("")
  })

  it("1..99 按原值显示", () => {
    expect(formatUnreadBadge(1)).toBe("1")
    expect(formatUnreadBadge(42)).toBe("42")
    expect(formatUnreadBadge(99)).toBe("99")
  })

  it("超过 99 统一显示 99+", () => {
    expect(formatUnreadBadge(100)).toBe("99+")
    expect(formatUnreadBadge(1234)).toBe("99+")
  })
})

describe("菜单角色过滤（《页面与路由》 导航可见性）", () => {
  it("游客只看到登录/注册", () => {
    expect(routesOf("guest")).toEqual(["/login", "/register"])
  })

  it("学生看到用户菜单，但看不到 staff / 后台", () => {
    const routes = routesOf("STUDENT")
    expect(routes).toContain("/training")
    expect(routes).toContain("/me/submissions")
    expect(routes).toContain("/me/favorites")
    expect(routes).toContain("/me/oj")
    expect(routes).toContain("/me/exports")
    expect(routes).toContain("/userscript")
    expect(routes).toContain("/rank")
    expect(routes).not.toContain("/coach/overview")
    expect(routes).not.toContain("/dashboard")
    expect(routes).not.toContain("/culture/review")
    expect(routes).not.toContain("/content/reports")
  })

  it("教师隐藏 OJ 绑定与插件安装说明，但保留「我的导出」（班级/团队/任务导出要用）", () => {
    const routes = routesOf("TEACHER")
    expect(routes).not.toContain("/me/oj")
    expect(routes).not.toContain("/userscript")
    expect(routes).toContain("/me/exports")
    expect(routes).toContain("/me/profile")
    expect(routes).toContain("/tasks")
    expect(routes).toContain("/rank")
    expect(routes).not.toContain("/coach/overview")
    expect(routes).not.toContain("/dashboard")
    expect(routes).toContain("/content/reports")
  })

  it("助教看到 staff 菜单但看不到后台", () => {
    const routes = routesOf("ASSISTANT")
    expect(routes).toContain("/rank")
    expect(routes).not.toContain("/coach/overview")
    expect(routes).toContain("/culture/review")
    expect(routes).not.toContain("/dashboard")
    expect(routes).toContain("/content/reports")
  })

  it("管理员看到全部后台入口（A01~A11 + J 缺口的同步作业）", () => {
    const routes = routesOf("ADMIN")
    for (const path of [
      "/dashboard",
      "/dashboard/users-roster",
      "/dashboard/teachers",
      "/dashboard/classes",
      "/dashboard/teams",
      "/dashboard/culture",
      "/dashboard/tasks",
      "/dashboard/bulletins",
      "/dashboard/system",
      "/dashboard/sync-jobs",
    ]) {
      expect(routes, missingAdminItem(path)).toContain(path)
    }
    expect(routes).toContain("/content/reports")
    expect(routes).not.toContain("/dashboard/reports")
  })

  it("周报与月报迁入 staff「内容管理」组：三角色可见、学生/游客不可见，后台组不再重复列", () => {
    const staff = NAV_SECTIONS.find((section) => section.key === "staff")
    expect(staff?.label).toBe("内容管理")
    expect(staff?.role).toBe("staff")
    expect(staff?.items[0]).toMatchObject({
      key: "content-reports",
      label: "周报与月报",
      route: "/content/reports",
    })
    expect(staff?.items.map((item) => item.key)).toEqual([
      "content-reports",
      "culture-review",
      "bulletin-new",
    ])
    for (const role of ["ADMIN", "ASSISTANT", "TEACHER"] as const) {
      expect(routesOf(role), roleExpectsReports(role)).toContain("/content/reports")
    }
    for (const role of ["guest", "STUDENT"] as const) {
      expect(routesOf(role), roleMissesReports(role)).not.toContain("/content/reports")
    }
    const admin = NAV_SECTIONS.find((section) => section.key === "admin")
    expect(admin?.items.find((item) => item.key === "admin-reports")).toBeUndefined()
    expect(admin?.items.map((item) => item.route)).not.toContain("/dashboard/reports")
    expect(admin?.items).toHaveLength(10)
  })

  it("后台用户管理与名单管理合并为唯一「用户与名单」入口", () => {
    const admin = NAV_SECTIONS.find((section) => section.key === "admin")
    expect(admin?.items.slice(0, 2).map((item) => item.key)).toEqual([
      "admin-home",
      "admin-users-roster",
    ])
    expect(admin?.items.find((item) => item.key === "admin-users-roster")?.label).toBe("用户与名单")
    const adminRoutes = routesOf("ADMIN")
    expect(adminRoutes).not.toContain("/dashboard/users")
    expect(adminRoutes).not.toContain("/dashboard/roster")
    for (const role of ["guest", "STUDENT", "ASSISTANT", "TEACHER"] as const) {
      expect(routesOf(role), roleMissesUsersRoster(role)).not.toContain("/dashboard/users-roster")
    }
  })

  it("roleVisible 对未知角色（undefined）默认可见，便于普通入口复用", () => {
    expect(roleVisible(undefined, ctxOf("STUDENT"))).toBe(true)
  })
})

describe("侧栏「我的」分组顺序（接入对收尾）", () => {
  it("顺序为 资料 → 成就 → 提交 → 导出 → OJ 绑定 → 插件安装说明", () => {
    const keys = NAV_SECTIONS.find((section) => section.key === "mine")?.items.map((i) => i.key)
    expect(keys).toEqual(["profile", "achievements", "submissions", "exports", "oj", "userscript"])
    // 不变式：OJ 绑定与插件安装说明相邻且收尾，导出不得再夹回两者之间
    expect(keys?.slice(-2)).toEqual(["oj", "userscript"])
  })
})

describe("群发与私信已下线", () => {
  it("侧栏不再有未读通知页与发送群发入口；公告保留", () => {
    for (const role of ["STUDENT", "ASSISTANT", "TEACHER", "ADMIN"] as const) {
      const routes = routesOf(role)
      expect(routes, roleStillSeesNotifications(role)).not.toContain("/messages/notifications")
      expect(routes, roleStillSeesBroadcast(role)).not.toContain("/broadcasts/new")
      expect(routes).toContain("/bulletins")
    }
  })

  it("侧栏不再有私信入口（任何角色）", () => {
    for (const role of ["STUDENT", "ASSISTANT", "TEACHER", "ADMIN"] as const) {
      expect(routesOf(role), roleStillSeesMessages(role)).not.toContain("/messages")
    }
  })
})

describe("菜单目标与路由对齐", () => {
  it("比赛赛历已并入比赛页：侧栏只留「比赛」，不再单列赛历", () => {
    const routes = routesOf("STUDENT")
    expect(routes).toContain("/contests")
    expect(routes).not.toContain("/contest-calendar")
  })

  it("所有菜单目标都是站内绝对路径（配合路由对齐测试查死链）", () => {
    for (const role of ["guest", "STUDENT", "TEACHER", "ADMIN"] as const) {
      for (const path of routesOf(role)) {
        const notAbsoluteReason = path + " 不是站内绝对路径"
        const protocolRelativeReason = path + " 不能是协议相对地址"
        expect(path.startsWith("/"), notAbsoluteReason).toBe(true)
        expect(path.startsWith("//"), protocolRelativeReason).toBe(false)
      }
    }
  })
})
