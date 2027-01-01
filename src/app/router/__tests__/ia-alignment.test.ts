/**
 * 路由表自洽（《页面与路由》 的路由侧不变量）。
 *
 * 不再维护 45 条页面路径清单：页面增删/改名不应让门禁红。
 * 断言路由表自身的不变量：
 * - 路径唯一；非 redirect 路由都有 name（守卫、导航与测试按 name 定位）；
 * - 页面路由懒加载，redirect 路由不挂组件；
 * - 每条路由 resolve 命中自己（动态段顺序不会互相遮蔽）；
 * - /dashboard/* 全部 requiresRole=admin；public 只有登录/注册/404；
 * - 旧 /admin/* 与 /contest-calendar 保留永久 redirect（无死链）；
 * - nav.ts 的每个菜单目标都能 resolve。
 */
import { describe, expect, it } from "vitest"
import { createMemoryHistory, type RouteLocationNormalized, type RouteRecordRaw } from "vue-router"
import { createAppRouter, routes } from "@/app/router"
import { navRouteTargets, type NavContext } from "@/app/nav"

/** 旧后台路径 → 新路径（保留 redirect，避免死链） */
const LEGACY_REDIRECTS: { from: string; to: string }[] = [
  { from: "/admin", to: "/dashboard" },
  { from: "/admin/teachers", to: "/dashboard/teachers" },
  { from: "/admin/classes", to: "/dashboard/classes" },
  { from: "/admin/teams", to: "/dashboard/teams" },
  { from: "/admin/tasks", to: "/dashboard/tasks" },
  { from: "/admin/sync-jobs", to: "/dashboard/sync-jobs" },
  { from: "/admin/operation-logs", to: "/dashboard/system?tab=logs" },
  { from: "/admin/system-configs", to: "/dashboard/system?tab=config" },
]

const MATERIALIZED: Record<string, string> = {
  ":id": "01930000-0000-7000-8000-000000000001",
  ":pathMatch(.*)*": "definitely-not-a-real-page",
}

const materialize = (path: string): string => {
  let result = path
  for (const [param, value] of Object.entries(MATERIALIZED)) {
    result = result.split(param).join(value)
  }
  return result
}

const flatten = (records: RouteRecordRaw[]): RouteRecordRaw[] => {
  const out: RouteRecordRaw[] = []
  for (const record of records) {
    out.push(record)
    if (record.children?.length) out.push(...flatten(record.children))
  }
  return out
}

const ALL_ROUTES = flatten(routes)
const byPath = new Map(ALL_ROUTES.map((record) => [record.path, record]))

const ALL_ROLES: NavContext[] = [
  { isLogin: false, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: false, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: true, isStaff: true, isAdmin: false },
  { isLogin: true, isTeacher: false, isStaff: true, isAdmin: true },
]

describe("路由表自洽", () => {
  it("路径唯一；非 redirect 路由都有 name", () => {
    const seen = new Set<string>()
    for (const record of ALL_ROUTES) {
      expect(record.path, "路由缺 path").toBeTruthy()
      const duplicateReason = "重复路径：" + record.path
      expect(seen.has(record.path), duplicateReason).toBe(false)
      seen.add(record.path)
      if (record.redirect) continue
      const nameReason = record.path + " 缺 name"
      expect(record.name, nameReason).toBeTruthy()
    }
  })

  it("每条路由 resolve 命中自己（动态段顺序不互相遮蔽）", () => {
    const router = createAppRouter(createMemoryHistory())
    for (const record of ALL_ROUTES) {
      if (record.redirect) continue
      const resolved = router.resolve(materialize(record.path))
      const selfReason = record.path + " 未命中自身"
      expect(resolved.name, selfReason).toBe(record.name)
    }
  })

  it("角色守卫统一 meta.requiresRole（staff / admin），后台全部 admin", () => {
    for (const record of ALL_ROUTES) {
      if (record.path === "/dashboard" || record.path.startsWith("/dashboard/")) {
        // 旧报告路径是 redirect（先落 /content/reports 再走 staff 守卫），不挂组件也不设 meta
        if (record.redirect) continue
        const roleReason = record.path + " 后台路由必须 requiresRole=admin"
        expect(record.meta?.requiresRole, roleReason).toBe("admin")
      }
      if (record.meta?.requiresRole) {
        expect(["staff", "admin"]).toContain(record.meta.requiresRole)
      }
    }
  })

  it("周报月报迁入内容管理：/content/reports 为 staff 规范路由，旧 /dashboard/reports 只留 redirect", () => {
    const page = byPath.get("/content/reports")
    expect(page?.name).toBe("ContentReports")
    expect(page?.meta?.requiresRole).toBe("staff")
    expect(page?.meta?.title).toBe("周报与月报")
    expect(typeof page?.component).toBe("function")
    const legacy = byPath.get("/dashboard/reports")
    expect(legacy?.redirect).toBeTruthy()
    expect(legacy?.name).toBeUndefined()
    expect(legacy?.component).toBeUndefined()
    expect(legacy?.meta).toBeUndefined()
    const redirect = legacy?.redirect
    expect(typeof redirect).toBe("function")
    if (typeof redirect === "function") {
      expect(
        redirect({
          fullPath: "/dashboard/reports?period=MONTH&anchor=2026-12-14&x=1",
          path: "/dashboard/reports",
          query: { period: "MONTH", anchor: "2026-12-14", x: ["1", "2"] },
          hash: "",
        } as RouteLocationNormalized),
      ).toEqual({
        path: "/content/reports",
        query: { period: "MONTH", anchor: "2026-12-14" },
        hash: "",
      })
      expect(
        redirect({
          fullPath: "/dashboard/reports",
          path: "/dashboard/reports",
          query: { period: ["WEEK", "MONTH"] as unknown as string[], anchor: "bad" },
          hash: "",
        } as unknown as RouteLocationNormalized),
      ).toEqual({ path: "/content/reports", query: { period: "WEEK", anchor: "bad" }, hash: "" })
    }
  })

  it("只有 /login、/register、404 是 public（其余都要会话）", () => {
    const publicPaths = ALL_ROUTES.filter((record) => record.meta?.public === true).map(
      (record) => record.path,
    )
    expect(publicPaths.sort()).toEqual(["/:pathMatch(.*)*", "/login", "/register"])
  })

  it("旧 /admin/* 全部 redirect 到 /dashboard/*（无死链）", () => {
    for (const legacy of LEGACY_REDIRECTS) {
      const record = byPath.get(legacy.from)
      const missingReason = legacy.from + " 缺少兼容 redirect"
      expect(record, missingReason).toBeTruthy()
      expect(typeof record?.redirect, legacy.from).toBe("string")
      const target = String(record?.redirect)
      const targetReason = legacy.from + " → " + target
      expect(target.startsWith(legacy.to.split("?")[0]), targetReason).toBe(true)
    }
  })

  it("统一后台页 /dashboard/users-roster 为管理员命名路由", () => {
    const record = byPath.get("/dashboard/users-roster")
    expect(record?.name).toBe("AdminUsersRoster")
    expect(record?.meta?.requiresRole).toBe("admin")
    expect(record?.meta?.title).toBe("用户与名单")
  })

  it("旧用户/名单路径重定向到统一页对应页签，用户路径丢弃旧 query", () => {
    const targetOf = (from: string, query: Record<string, string> = {}) => {
      const record = byPath.get(from)
      const redirect = record?.redirect
      const missingReason = from + " 缺少 redirect"
      expect(redirect, missingReason).toBeTruthy()
      if (typeof redirect !== "function") return redirect
      return redirect({ fullPath: from, path: from, query, hash: "" } as RouteLocationNormalized)
    }
    expect(targetOf("/dashboard/users", { tab: "students", role: "ADMIN" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "users" },
    })
    expect(targetOf("/admin/users", { keyword: "x" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "users" },
    })
    expect(targetOf("/dashboard/roster", { tab: "students", status: "FAILED" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "students" },
      hash: "",
    })
    expect(targetOf("/dashboard/roster", { status: "FAILED" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "import", status: "FAILED" },
      hash: "",
    })
    expect(targetOf("/dashboard/roster", { status: "SUCCEEDED" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "import", status: "SUCCEEDED" },
      hash: "",
    })
    expect(targetOf("/dashboard/roster", { status: "OTHER", tab: "other" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "import" },
      hash: "",
    })
    expect(targetOf("/dashboard/roster/:batchId", { status: "FAILED" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "import", status: "FAILED" },
      hash: "",
    })
    expect(targetOf("/admin/roster", {})).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "import" },
      hash: "",
    })
    expect(targetOf("/admin/roster/:batchId", { status: "SUCCEEDED" })).toEqual({
      path: "/dashboard/users-roster",
      query: { tab: "import", status: "SUCCEEDED" },
      hash: "",
    })
  })

  it("已合并的页面保留永久 redirect（比赛赛历 → 比赛页赛历 tab）", () => {
    const record = byPath.get("/contest-calendar")
    expect(record, "/contest-calendar 缺少兼容 redirect").toBeTruthy()
    expect(record?.redirect).toEqual({ path: "/contests", query: { tab: "calendar" } })
  })

  it("全组状态并入公开排行榜：/coach/overview → /rank?tab=classes，不再挂组件/角色元信息", () => {
    const record = byPath.get("/coach/overview")
    expect(record?.redirect).toEqual({ path: "/rank", query: { tab: "classes" } })
    expect(record?.name).toBeUndefined()
    expect(record?.component).toBeUndefined()
    expect(record?.meta).toBeUndefined()
    const rank = byPath.get("/rank")
    expect(rank?.name).toBe("Rank")
    expect(rank?.meta?.requiresRole).toBeUndefined()
  })

  it("已下线页面的旧链接保留 redirect（群发 → 公告、私信 → 主页，不留空白页）", () => {
    expect(byPath.get("/messages/notifications")?.redirect).toBe("/bulletins")
    expect(byPath.get("/broadcasts/new")?.redirect).toBe("/bulletins/new")
    expect(byPath.get("/messages")?.redirect).toBe("/")
    expect(byPath.get("/messages/:conversationId")?.redirect).toBe("/")
  })

  it("导航菜单的每个目标都能 resolve（无死链）", () => {
    const router = createAppRouter(createMemoryHistory())
    const targets = new Set(ALL_ROLES.flatMap((ctx) => navRouteTargets(ctx)))
    expect(targets.size).toBeGreaterThanOrEqual(29)
    for (const target of targets) {
      const resolved = router.resolve(target)
      const resolveReason = "菜单目标解析失败：" + target
      const matchedReason = "菜单目标没有命中记录：" + target
      expect(resolved.name, resolveReason).not.toBe("NotFound")
      expect(resolved.matched.length, matchedReason).toBeGreaterThan(0)
    }
  })

  it("侧栏不能把非管理员导向后台（菜单角色过滤）", () => {
    const studentTargets = navRouteTargets(ALL_ROLES[1] as NavContext)
    expect(studentTargets.filter((path) => path.startsWith("/dashboard"))).toEqual([])
    const staffTargets = navRouteTargets(ALL_ROLES[2] as NavContext)
    expect(staffTargets.filter((path) => path.startsWith("/dashboard"))).toEqual([])
  })
})
